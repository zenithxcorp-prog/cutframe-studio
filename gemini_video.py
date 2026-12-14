import json
import re
import subprocess
import time
from pathlib import Path
from typing import Any
import requests
from db import STORAGE_DIR

def compress_for_ai(video_path: str, tag: str) -> Path:
    """3-second Termux proxy (~1-3 MB) so Gemini watches the FULL video + hears FULL audio fast."""
    out = STORAGE_DIR / "keyframes" / f"aiproxy_{tag}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-threads", "0",
        "-i", str(video_path),
        "-vf", "scale='min(480,iw)':-2,fps=5",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "33", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ac", "1", "-ar", "16000", "-b:a", "40k",
        "-movflags", "+faststart", str(out),
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=90, check=False)
    if r.returncode != 0 or not out.exists() or out.stat().st_size < 1000:
        return Path(video_path)
    return out

def upload_video_to_gemini(video_path: Path, api_key: str, display_name: str = "clip") -> dict[str, str]:
    size = video_path.stat().st_size
    start_url = f"https://generativelanguage.googleapis.com/upload/v1beta/files?key={api_key}"
    headers = {
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": str(size),
        "X-Goog-Upload-Header-Content-Type": "video/mp4",
        "Content-Type": "application/json",
    }
    r1 = requests.post(start_url, headers=headers, json={"file": {"display_name": display_name}}, timeout=30)
    r1.raise_for_status()
    upload_url = r1.headers.get("X-Goog-Upload-URL") or r1.headers.get("x-goog-upload-url")
    if not upload_url:
        raise RuntimeError("Gemini resumable upload URL missing.")

    with open(video_path, "rb") as fh:
        r2 = requests.post(
            upload_url,
            headers={
                "Content-Length": str(size),
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize",
            },
            data=fh,
            timeout=180,
        )
    r2.raise_for_status()
    info = r2.json().get("file", {})
    uri, name = info.get("uri", ""), info.get("name", "")
    if not uri or not name:
        raise RuntimeError(f"Gemini upload returned invalid metadata: {r2.text[:200]}")

    # Wait until Gemini finishes indexing the video (usually 2-6 seconds for 2MB proxy)
    poll_url = f"https://generativelanguage.googleapis.com/v1beta/{name}?key={api_key}"
    for _ in range(35):
        pr = requests.get(poll_url, timeout=20)
        if pr.ok:
            st = pr.json().get("state")
            if st == "ACTIVE":
                return {"uri": uri, "name": name}
            if st == "FAILED":
                raise RuntimeError("Gemini video processing failed.")
        time.sleep(1.5)
    raise TimeoutError("Gemini video indexing timed out.")

def delete_gemini_file(file_name: str, api_key: str) -> None:
    if not file_name:
        return
    try:
        requests.delete(f"https://generativelanguage.googleapis.com/v1beta/{file_name}?key={api_key}", timeout=10)
    except Exception:
        pass

def _parse_json(text: str) -> Any:
    c = re.sub(r"^```(?:json)?\s*", "", (text or "").strip(), flags=re.I)
    c = re.sub(r"\s*```$", "", c).strip()
    try:
        obj = json.loads(c)
    except json.JSONDecodeError:
        m = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", c)
        if not m:
            raise ValueError(f"Gemini did not return valid JSON: {c[:220]}")
        obj = json.loads(m.group(1))
    if isinstance(obj, str):
        try:
            obj = json.loads(obj)
        except Exception:
            pass
    return obj

def analyze_with_native_videos(
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    videos: list[tuple[str, str]],
    timeout: int = 120,
) -> Any:
    """
    videos: list of (label, local_file_path) — e.g. [("SAMPLE_VIDEO", path1), ("RAW_VIDEO", path2)]
    Uploads lightweight proxies, runs true multimodal video+audio understanding, then cleans up.
    """
    uploaded: list[tuple[str, dict[str, str]]] = []
    try:
        for idx, (label, vpath) in enumerate(videos):
            proxy = compress_for_ai(vpath, f"{int(time.time())}_{idx}")
            meta = upload_video_to_gemini(proxy, api_key, display_name=label)
            uploaded.append((label, meta))

        parts: list[dict[str, Any]] = []
        for label, meta in uploaded:
            parts.append({"text": f"[{label}]"})
            parts.append({"file_data": {"mime_type": "video/mp4", "file_uri": meta["uri"]}})
        parts.append({"text": user_prompt})

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model or 'gemini-2.5-flash'}:generateContent?key={api_key}"
        body = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
        }
        r = requests.post(url, json=body, timeout=timeout)
        r.raise_for_status()
        cands = r.json().get("candidates") or []
        if not cands:
            raise RuntimeError("Gemini returned empty response.")
        txt = "".join(p.get("text", "") for p in (cands[0].get("content", {}).get("parts") or []) if isinstance(p, dict))
        return _parse_json(txt)
    finally:
        for _, meta in uploaded:
            delete_gemini_file(meta.get("name", ""), api_key)
