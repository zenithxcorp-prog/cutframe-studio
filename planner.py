import json
from pathlib import Path
from typing import Any
from gemini_video import analyze_with_native_videos
from providers import call_ai
from validator import (
    SUPPORTED_EFFECT_OPS, SUPPORTED_MOGRAPH_TEMPLATES,
    SUPPORTED_SFX, SUPPORTED_XFADES, _as_dict, _as_list, _num, validate_plan,
)

PRO_STYLE_PRESETS = {
    "auto_best": {
        "title": "Auto Best Pro AI", "lut": "teal_orange",
        "avg_clip": 2.8, "transitions": ["fadewhite", "smoothleft"], "vignette": True, "grain": False, "zoom": True,
        "desc": "Watch the full footage and choose the strongest professional editing style, pacing, cuts, captions, and sound design for this specific content.",
    },
    "viral_dark_neon": {
        "title": "Viral Dark-Neon Reels", "lut": "moody_dark",
        "avg_clip": 2.3, "transitions": ["fadewhite", "zoomin"], "vignette": True, "grain": False, "zoom": True,
        "desc": "High-retention dark-neon reel: sharp hook, tight cuts, punch-in zooms on emphasis words, moody_dark LUT, selective data/callout graphics ONLY when spoken content justifies them, word-pop captions, and crisp SFX.",
    },
    "cinematic_story": {
        "title": "Cinematic Storytelling", "lut": "warm_film",
        "avg_clip": 4.0, "transitions": ["fade", "dissolve"], "vignette": True, "grain": True, "zoom": False,
        "desc": "warm_film 3D LUT, subtle film grain, smooth_zoom drift, deliberate emotional pacing, clean lower-third titles, deep boom/riser SFX.",
    },
    "talking_head_pro": {
        "title": "Pro Talking Head", "lut": "clean_pro",
        "avg_clip": 3.0, "transitions": ["fade", "smoothleft"], "vignette": False, "grain": False, "zoom": True,
        "desc": "Cut all dead silences, retakes, and stutters. Alternate clean punch-in zooms on key sentences, crisp voice, clean_pro LUT, accurate 2-4 word captions, and minimal non-distracting callouts.",
    },
    "high_energy_montage": {
        "title": "High-Energy Montage", "lut": "teal_orange",
        "avg_clip": 1.7, "transitions": ["fadewhite", "wipeleft", "zoomin"], "vignette": True, "grain": False, "zoom": True,
        "desc": "Beat-synced energetic cuts, teal_orange LUT, flash/wipe transitions, punchy boom/whoosh/hit SFX.",
    },
    "minimal_clean": {
        "title": "Minimal Clean", "lut": "clean_pro",
        "avg_clip": 3.6, "transitions": ["fade", "dissolve"], "vignette": False, "grain": False, "zoom": False,
        "desc": "Natural color balance, calm pacing, clean cuts, zero clutter, and legible captions.",
    },
}

STYLE_SYSTEM_PROMPT = """You are a Principal Video Editor analyzing a reference video you are directly watching and hearing.
Extract its REAL editing style into strict JSON:
{
  "style_summary": "2 concise sentences on pacing, hook, color mood, graphics usage, transitions, and sound design",
  "aspect_ratio": "9:16|16:9|1:1|4:5",
  "pacing": {"cuts_per_minute": 18, "avg_clip_duration_sec": 2.6, "hook_duration_sec": 2.4},
  "motion": {"punch_zoom_recommended": true, "typical_zoom_factor": 1.14},
  "color": {"lut": "teal_orange|moody_dark|warm_film|clean_pro", "vignette": true, "film_grain": false},
  "mograph_style": {"enabled": true, "theme": "crimson|amber|cyan|emerald"},
  "preferred_transitions": ["fadewhite", "smoothleft", "zoomin"]
}"""

V4_DIRECTOR_PROMPT = f"""You are a World-Class Pro Video Editor (Premiere Pro / After Effects / VN Director).
You are DIRECTLY WATCHING AND HEARING the uploaded video(s). Do NOT guess or use generic filler text!
- Allowed transition_in: {sorted(SUPPORTED_XFADES)} + ["flash_white", "film_burn"] or null.
- Allowed effects (objects {{"op": "...", "params": {{}}}}): {sorted(SUPPORTED_EFFECT_OPS)}.
  For lut3d: {{"op": "lut3d", "params": {{"name": "teal_orange|moody_dark|warm_film|clean_pro"}}}}.
- Allowed mograph_overlays templates: {sorted(SUPPORTED_MOGRAPH_TEMPLATES)}. Themes: "crimson", "amber", "cyan", "emerald".
  IMPORTANT: Only use mograph_overlays when they genuinely fit the actual words/stats spoken in the RAW video! Never invent fake generic titles like "WATCH THIS" or "KEY IMPACT". Use actual words/numbers spoken in the video. If clean footage + captions looks more pro, leave mograph_overlays sparse or empty.
- Allowed sfx_events: {sorted(SUPPORTED_SFX)} (keep volume_db between -7.0 and -4.0).

CRITICAL RULES:
1. CUTS & STORY: Watch the RAW video carefully. Remove dead air, pauses, stutters, or boring parts. Never cut mid-word! Align cuts with natural sentence boundaries or music beats.
2. CAPTIONS: Transcribe the actual spoken dialogue accurately (fix Hinglish/Hindi spelling properly) into punchy 2-4 word captions synced to the FINAL edited timeline (after cuts!). If the raw video already has baked-in captions at the bottom, place caption_style vertical_position_pct at 0.18 (top) or keep captions minimal so there is ZERO text collision.
3. VN VIDEO EDITOR HANDOFF (KEY PRODUCT FEATURE): Whenever a pro effect from the Sample Video or user goal cannot be done perfectly in FFmpeg (e.g., subject background cutout, optical-flow speed ramp curve, 3D camera shake/tracking, custom B-roll PIP mask, animated sticker), DO NOT fake it. Add an exact, beginner-friendly entry in "unsupported_operations" with:
   - exact "timeline_position_sec" on the FINAL edited video,
   - exact "vn_menu_path" (e.g. "VN -> PIP -> Mask" or "VN -> Speed -> Curve"),
   - short, crystal-clear "step_by_step_instructions" that even a complete non-editor can follow while watching the video!

Return ONLY valid JSON:
{{
  "chosen_pro_style": "Style Name",
  "story_summary": "2-3 concise sentences explaining the real edits made based on watching the footage",
  "settings": {{"aspect_ratio": "9:16", "fps": 24, "crf": 21, "target_lufs": -14.0}},
  "caption_style": {{"font_family": "Montserrat ExtraBold", "primary_color_hex": "#FFFFFF", "highlight_color_hex": "#FACC15", "vertical_position_pct": 0.78}},
  "video_track": [{{"clip_id": "clip_1", "media_asset_id": "raw_1", "source_in_sec": 0.0, "source_out_sec": 3.5, "speed": 1.0, "reframe_x_offset": 0.0, "transition_in": null, "transition_duration_sec": 0.0, "effects": [{{"op": "lut3d", "params": {{"name": "clean_pro"}}}}, {{"op": "sharpen", "params": {{}}}}]}}],
  "mograph_overlays": [],
  "sfx_events": [],
  "audio_tracks": [],
  "captions": [],
  "unsupported_operations": [
    {{"task_name": "Short clear title", "status": "not_executed", "reason": "Why VN is better for this", "timeline_position_sec": 0.0, "recommended_app": "VN Video Editor", "vn_menu_path": "VN -> Exact Menu", "step_by_step_instructions": ["Step 1", "Step 2"], "fallback_applied_in_render": "What AI already rendered cleanly"}}
  ]
}}"""

def _default_style_profile(p0: dict[str, Any]) -> dict[str, Any]:
    pm, cm, meta = _as_dict(p0.get("pacing_measured")), _as_dict(p0.get("color_measured")), _as_dict(p0.get("metadata"))
    cpm = _num(pm.get("cuts_per_minute"), 18.0)
    avg_c = _num(pm.get("avg_clip_duration_sec"), 2.8)
    dark = _num(cm.get("avg_luminance"), 128) < 105
    return {
        "style_summary": f"Reference style: {cpm:.1f} cuts/min, {avg_c:.1f}s avg clip, {meta.get('aspect_ratio','9:16')}.",
        "aspect_ratio": meta.get("aspect_ratio", "9:16"),
        "pacing": {"cuts_per_minute": cpm, "avg_clip_duration_sec": avg_c, "hook_duration_sec": _num(pm.get("hook_duration_sec"), 2.4)},
        "motion": {"punch_zoom_recommended": cpm >= 14, "typical_zoom_factor": 1.14},
        "color": {"lut": "moody_dark" if dark else "teal_orange", "vignette": dark, "film_grain": False},
        "mograph_style": {"enabled": True, "theme": "crimson" if dark else "amber"},
        "preferred_transitions": ["fadewhite", "smoothleft"],
    }

def build_style_profile(analyses: list[dict[str, Any]], provider: dict[str, Any] | None, api_key: str, sample_path: str | None = None) -> dict[str, Any]:
    base = _default_style_profile(analyses[0])
    if provider and api_key:
        try:
            if provider.get("provider_type") == "gemini" and sample_path and Path(sample_path).exists():
                ai_prof = analyze_with_native_videos(
                    api_key, provider.get("vision_model", "gemini-2.5-flash"),
                    STYLE_SYSTEM_PROMPT,
                    f"Analyze this reference video and its telemetry:\n{json.dumps(analyses[0], ensure_ascii=False)}",
                    [("SAMPLE_REFERENCE_VIDEO", sample_path)],
                )
            else:
                kfs = [k for a in analyses for k in _as_list(a.get("keyframes"))]
                ai_prof = call_ai(provider, api_key, STYLE_SYSTEM_PROMPT, json.dumps(analyses, ensure_ascii=False), kfs[:5], True)
            if isinstance(ai_prof, dict):
                for k in ("pacing", "motion", "color", "mograph_style"):
                    if isinstance(ai_prof.get(k), dict): base[k].update(ai_prof[k])
                if isinstance(ai_prof.get("style_summary"), str) and ai_prof["style_summary"].strip():
                    base["style_summary"] = ai_prof["style_summary"].strip()
                if isinstance(ai_prof.get("aspect_ratio"), str): base["aspect_ratio"] = ai_prof["aspect_ratio"]
                if isinstance(ai_prof.get("preferred_transitions"), list) and ai_prof["preferred_transitions"]:
                    base["preferred_transitions"] = [str(x) for x in ai_prof["preferred_transitions"] if x]
        except Exception:
            pass
    return base

def _split_skipping_silences(dur: float, silences: list[Any], seg_len: float) -> list[tuple[float, float]]:
    active, cur = [], 0.0
    for s in _as_list(silences):
        if not isinstance(s, dict): continue
        st, en = _num(s.get("start"), 0.0), _num(s.get("end"), dur)
        if en - st >= 0.70 and st > cur + 0.5:
            active.append((cur, st)); cur = en
    if dur - cur >= 0.5: active.append((cur, dur))
    if not active: active = [(0.0, dur)]
    out = []
    for a, b in active:
        t = a
        while t < b - 0.35 and len(out) < 12:
            nxt = min(b, t + seg_len)
            if b - nxt < 0.85: nxt = b
            out.append((round(t, 2), round(nxt, 2)))
            t = nxt
    return out or [(0.0, round(dur, 2))]

def _clean_local_plan_no_key(media: list[dict[str, Any]], cfg: dict[str, Any], aspect: str, label: str) -> dict[str, Any]:
    """Clean local edit ONLY when no API key is configured. ZERO fake hardcoded text boxes!"""
    vids = [m for m in media if m.get("role") == "raw_video" and _as_dict(m.get("metadata")).get("has_video")]
    bgm = [m for m in media if m.get("role") == "music"]
    vt, lut = [], cfg.get("lut", "clean_pro")
    trs = cfg.get("transitions") or ["fade"]
    for m in vids:
        meta = _as_dict(m.get("metadata"))
        dur = max(0.5, _num(meta.get("duration"), 6.0))
        segs = _split_skipping_silences(dur, _as_list(meta.get("silences")), float(cfg.get("avg_clip", 3.2)))
        for idx, (s0, s1) in enumerate(segs[:10]):
            fx = [{"op": "lut3d", "params": {"name": lut}}, {"op": "sharpen", "params": {}}]
            if cfg.get("zoom", True) and idx % 2 == 1:
                fx.append({"op": "punch_zoom", "params": {"factor": 1.12}})
            if cfg.get("vignette"): fx.append({"op": "vignette", "params": {"angle": 0.38}})
            vt.append({"clip_id": f"c_{len(vt)+1}", "media_asset_id": m["id"], "source_in_sec": s0, "source_out_sec": s1,
                       "speed": 1.0, "reframe_x_offset": 0.0,
                       "transition_in": None if len(vt) == 0 else trs[len(vt) % len(trs)],
                       "transition_duration_sec": 0.0 if len(vt) == 0 else 0.20, "effects": fx})
    at = [{"track_id": "bgm_1", "role": "music", "media_asset_id": bgm[0]["id"], "source_in_sec": 0.0, "volume_db": -16.0, "duck_against_dialogue": True}] if bgm else []
    return {
        "chosen_pro_style": f"{label} (Local Mode)",
        "story_summary": "No Gemini API key configured: applied clean silence-trimmed cuts, 3D LUT color grading, subtle punch-zooms, and voice mastering (zero fake graphics). Add a Gemini API key for full AI video watching, synced captions, and smart VN handoff.",
        "settings": {"aspect_ratio": aspect, "fps": 24, "crf": 21, "target_lufs": -14.0},
        "video_track": vt, "mograph_overlays": [], "sfx_events": [], "audio_tracks": at, "captions": [],
        "unsupported_operations": [{
            "task_name": "Add Gemini API Key for Full AI Vision",
            "status": "not_executed", "reason": "Running in offline local mode without Gemini key.",
            "timeline_position_sec": 0.0, "recommended_app": "VN Video Editor", "vn_menu_path": "VN -> Text -> Auto Captions",
            "step_by_step_instructions": ["Set a Gemini API key in the top-right button so AI watches your video, or add Auto Captions inside VN."],
            "fallback_applied_in_render": "Clean silence cuts, 3D LUT grade, zooms & voice EQ rendered.",
        }],
    }

def _compact_media(media: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{
        "media_asset_id": m["id"], "role": m["role"], "filename": m["filename"],
        "duration": _as_dict(m.get("metadata")).get("duration"),
        "aspect_ratio": _as_dict(m.get("metadata")).get("aspect_ratio"),
        "has_audio": _as_dict(m.get("metadata")).get("has_audio"),
        "bpm": _as_dict(m.get("metadata")).get("bpm"),
        "beats": _as_list(_as_dict(m.get("metadata")).get("beats"))[:35],
        "silences": _as_list(_as_dict(m.get("metadata")).get("silences"))[:10],
    } for m in media]

def generate_or_revise_plan(media, style, instr, curr_plan, history, prov, key, sample_path: str | None = None):
    mmap = {m["id"]: m for m in media}
    st = _as_dict(style)
    if prov and key:
        vids = [m for m in media if m.get("role") == "raw_video" and Path(m["file_path"]).exists()]
        videos_to_watch = []
        if sample_path and Path(sample_path).exists():
            videos_to_watch.append(("SAMPLE_STYLE_VIDEO", sample_path))
        for m in vids[:2]:
            videos_to_watch.append((f"RAW_VIDEO ({m['id']})", m["file_path"]))
        payload = {
            "mode": "STYLE_TRANSFER",
            "task": "Watch SAMPLE_STYLE_VIDEO (if attached) + RAW_VIDEO. Replicate the sample's exact editing rhythm, look, transitions, and energy onto RAW_VIDEO. Put anything FFmpeg cannot execute into VN Video Editor handoff steps.",
            "user_instruction": instr,
            "extracted_sample_telemetry": st,
            "raw_media_specs": _compact_media(media),
        }
        try:
            raw = analyze_with_native_videos(
                key, prov.get("vision_model", "gemini-2.5-flash"),
                V4_DIRECTOR_PROMPT, json.dumps(payload, ensure_ascii=False), videos_to_watch,
            )
            res = validate_plan(raw, mmap)
            if res["valid"]:
                return res
            return {"valid": False, "plan": {}, "warnings": [], "errors": ["Gemini returned an incomplete edit plan: " + "; ".join(res.get("errors", []))]}
        except Exception as exc:
            return {"valid": False, "plan": {}, "warnings": [], "errors": [f"Gemini Native Video AI error: {exc}"]}

    c = _as_dict(st.get("color"))
    cfg = {"lut": c.get("lut", "clean_pro"), "avg_clip": _num(_as_dict(st.get("pacing")).get("avg_clip_duration_sec"), 3.0),
           "transitions": _as_list(st.get("preferred_transitions")) or ["fade"], "vignette": bool(c.get("vignette", False)), "zoom": True}
    return validate_plan(_clean_local_plan_no_key(media, cfg, str(st.get("aspect_ratio") or "9:16"), "Style Transfer"), mmap)

def generate_auto_pro_plan(media, preset_key, instr, aspect_override, prov, key):
    mmap = {m["id"]: m for m in media}
    cfg = PRO_STYLE_PRESETS.get(preset_key, PRO_STYLE_PRESETS["auto_best"])
    if prov and key:
        vids = [m for m in media if m.get("role") == "raw_video" and Path(m["file_path"]).exists()]
        videos_to_watch = [(f"RAW_VIDEO ({m['id']})", m["file_path"]) for m in vids[:3]]
        payload = {
            "mode": "AUTO_PRO_EDIT",
            "preset": preset_key,
            "preset_direction": cfg["desc"],
            "target_aspect_ratio": aspect_override,
            "user_instruction": instr,
            "raw_media_specs": _compact_media(media),
        }
        try:
            raw = analyze_with_native_videos(
                key, prov.get("vision_model", "gemini-2.5-flash"),
                V4_DIRECTOR_PROMPT, json.dumps(payload, ensure_ascii=False), videos_to_watch,
            )
            res = validate_plan(raw, mmap)
            if res["valid"]:
                return res
            return {"valid": False, "plan": {}, "warnings": [], "errors": ["Gemini returned an incomplete Auto Pro plan: " + "; ".join(res.get("errors", []))]}
        except Exception as exc:
            return {"valid": False, "plan": {}, "warnings": [], "errors": [f"Gemini Native Video AI error: {exc}"]}

    vids = [m for m in media if m.get("role") == "raw_video"]
    aspect = aspect_override if aspect_override in ("9:16", "16:9", "1:1", "4:5") else str(_as_dict(vids[0].get("metadata")).get("aspect_ratio") or "9:16")
    return validate_plan(_clean_local_plan_no_key(media, cfg, aspect, cfg["title"]), mmap)
