import base64
import json
import re
from pathlib import Path
from typing import Any
import requests

def _b64(path: str) -> str:
    return base64.b64encode(Path(path).read_bytes()).decode("ascii")

def _parse_json(text: str) -> Any:
    c = re.sub(r"^```(?:json)?\s*", "", (text or "").strip(), flags=re.I)
    c = re.sub(r"\s*```$", "", c).strip()
    obj = None
    try:
        obj = json.loads(c)
    except json.JSONDecodeError:
        m = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", c)
        if not m:
            raise ValueError(f"Invalid JSON from AI: {c[:180]}")
        obj = json.loads(m.group(1))
    # Unwrap double-encoded JSON strings if model returned a quoted JSON blob
    for _ in range(2):
        if isinstance(obj, str):
            try:
                obj = json.loads(obj)
            except Exception:
                break
    return obj

def call_ai(provider: dict[str, Any], api_key: str, system_prompt: str,
            user_prompt: str, image_paths: list[str] | None = None,
            expect_json: bool = True, timeout: int = 90) -> Any:
    ptype = provider.get("provider_type", "gemini")
    imgs = [p for p in (image_paths or [])[:6] if p and Path(p).exists()]
    model = provider.get("vision_model") if imgs else provider.get("text_model")
    model = model or "gemini-2.5-flash"
    base = (provider.get("base_url") or "").rstrip("/")

    if ptype == "gemini":
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        parts = [{"text": user_prompt}] + [{"inline_data": {"mime_type": "image/jpeg", "data": _b64(p)}} for p in imgs]
        body: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"temperature": 0.25},
        }
        if expect_json:
            body["generationConfig"]["responseMimeType"] = "application/json"
        r = requests.post(url, json=body, timeout=timeout)
        r.raise_for_status()
        cands = r.json().get("candidates") or []
        if not cands:
            raise ValueError("Gemini returned empty candidates")
        txt = "".join(p.get("text", "") for p in (cands[0].get("content", {}).get("parts") or []) if isinstance(p, dict))
        return _parse_json(txt) if expect_json else txt

    if ptype in ("openai", "custom"):
        url = f"{base or 'https://api.openai.com/v1'}/chat/completions"
        content = [{"type": "text", "text": user_prompt}] + [
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{_b64(p)}"}} for p in imgs
        ]
        body = {
            "model": model, "temperature": 0.25,
            "messages": [{"role": "system", "content": system_prompt},
                         {"role": "user", "content": content if imgs else user_prompt}],
        }
        if expect_json and ptype == "openai":
            body["response_format"] = {"type": "json_object"}
        r = requests.post(url, headers={"Authorization": f"Bearer {api_key}"}, json=body, timeout=timeout)
        r.raise_for_status()
        txt = r.json()["choices"][0]["message"]["content"]
        return _parse_json(txt) if expect_json else txt

    if ptype == "anthropic":
        url = f"{base or 'https://api.anthropic.com'}/v1/messages"
        content = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": _b64(p)}} for p in imgs]
        content.append({"type": "text", "text": user_prompt})
        headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"}
        body = {"model": model, "max_tokens": 4096, "system": system_prompt, "messages": [{"role": "user", "content": content}]}
        r = requests.post(url, headers=headers, json=body, timeout=timeout)
        r.raise_for_status()
        txt = r.json()["content"][0]["text"]
        return _parse_json(txt) if expect_json else txt

    raise ValueError(f"Unsupported provider: {ptype}")

def test_provider_connection(provider: dict[str, Any], api_key: str) -> dict[str, Any]:
    try:
        res = call_ai(provider, api_key, "Reply JSON only.", 'Return {"status":"ok"}', None, True, 25)
        return {"ok": True, "response": res}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
