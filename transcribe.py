import base64
import json
import re
import subprocess
from pathlib import Path
from typing import Any
import requests
from db import STORAGE_DIR

def _extract_audio_mp3(video_path: str, tag: str) -> Path | None:
    out = STORAGE_DIR / "keyframes" / f"aud_{tag}.mp3"
    out.parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", video_path, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", str(out)
    ], capture_output=True, text=True, timeout=60, check=False)
    return out if r.returncode == 0 and out.exists() and out.stat().st_size > 200 else None

def transcribe_video(video_path: str, tag: str, provider: dict[str, Any] | None, api_key: str) -> list[dict[str, Any]]:
    if not provider or not api_key:
        return []
    mp3 = _extract_audio_mp3(video_path, tag)
    if not mp3:
        return []
    ptype = provider.get("provider_type", "")
    try:
        if ptype == "gemini":
            model = provider.get("vision_model") or "gemini-2.5-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            b64 = base64.b64encode(mp3.read_bytes()).decode("ascii")
            prompt = (
                "Transcribe this audio with accurate timestamps for video editing sync. "
                "Return ONLY a JSON array of objects: "
                '[{"start": 0.0, "end": 2.3, "text": "spoken phrase", "keywords": ["key1"]}]. '
                "Keep segments short (1.5 to 3.5 seconds each)."
            )
            body = {
                "contents": [{"role": "user", "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "audio/mp3", "data": b64}}
                ]}],
                "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
            }
            r = requests.post(url, json=body, timeout=90)
            r.raise_for_status()
            txt = r.json()["candidates"][0]["content"]["parts"][0]["text"]
            m = re.search(r"\[[\s\S]*\]", txt)
            return json.loads(m.group(0)) if m else json.loads(txt)

        if ptype == "openai":
            url = f"{(provider.get('base_url') or 'https://api.openai.com/v1').rstrip('/')}/audio/transcriptions"
            with open(mp3, "rb") as fh:
                r = requests.post(
                    url,
                    headers={"Authorization": f"Bearer {api_key}"},
                    files={"file": (mp3.name, fh, "audio/mpeg")},
                    data={"model": "whisper-1", "response_format": "verbose_json"},
                    timeout=90,
                )
            r.raise_for_status()
            segs = r.json().get("segments") or []
            return [{"start": round(float(s["start"]), 2), "end": round(float(s["end"]), 2), "text": s["text"].strip(), "keywords": []} for s in segs]
    except Exception:
        return []
    return []
