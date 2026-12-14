from copy import deepcopy
from pathlib import Path
from typing import Any
from db import STORAGE_DIR

SUPPORTED_EFFECT_OPS = {
    "punch_zoom", "smooth_zoom", "ken_burns", "color_eq", "lut3d",
    "vignette", "film_grain", "gaussian_blur", "sharpen", "mirror_h",
}

SUPPORTED_XFADES = {
    "fade", "fadeblack", "fadewhite", "wipeleft", "wiperight",
    "slideleft", "slideright", "smoothleft", "smoothright",
    "dissolve", "zoomin", "circleopen", "circleclose",
}

TRANSITION_ALIASES = {"flash_white": "fadewhite", "film_burn": "fadewhite", "flash": "fadewhite", "cut": None, "none": None}
SUPPORTED_MOGRAPH_TEMPLATES = {"kinetic_hook", "glow_title_box", "bar_chart_card", "icon_cards_grid", "floating_callout", "lower_third"}
SUPPORTED_THEMES = {"crimson", "amber", "cyan", "emerald"}
SUPPORTED_SFX = {"pop", "whoosh", "riser", "hit", "boom", "click"}
SUPPORTED_LUTS = {"teal_orange", "moody_dark", "warm_film", "clean_pro"}

VN_GUIDES = {
    "motion_tracking": ("VN -> Overlay -> Keyframe", [
        "Import the exported MP4 into VN Video Editor and move playhead to the timestamp.",
        "Add your overlay/text, tap Keyframe, and nudge every 0.3s to follow the subject.",
    ]),
    "3d_camera_tracking": ("VN -> Keyframe + Scale/Rotate", [
        "Split the clip in VN at the timestamp and animate Scale (100% -> 115%) + Rotate (-3 to +3 deg).",
    ]),
    "rotoscope_mask": ("VN -> PIP (Overlay) -> Mask / Chroma", [
        "Duplicate the clip to the PIP track in VN and apply Mask/Chroma to isolate the subject.",
    ]),
    "speed_ramp_curve": ("VN -> Speed -> Curve", [
        "Split at the timestamp in VN -> Speed -> Curve -> select Montage or Hero.",
    ]),
}

def _as_dict(v: Any) -> dict[str, Any]:
    return v if isinstance(v, dict) else {}

def _as_list(v: Any) -> list[Any]:
    return v if isinstance(v, list) else []

def _num(v: Any, default: float) -> float:
    try:
        return float(v)
    except Exception:
        return default

def _norm_vn_item(item: Any, fallback_ts: float = 0.0) -> dict[str, Any]:
    if isinstance(item, str):
        return {
            "task_name": "VN Editor Polish", "status": "not_executed",
            "reason": "Requires manual finish in VN Video Editor.",
            "timeline_position_sec": round(fallback_ts, 2),
            "recommended_app": "VN Video Editor", "vn_menu_path": "VN -> FX / Speed / Overlay",
            "step_by_step_instructions": [item],
            "fallback_applied_in_render": "All core cuts, 3D LUT grade, graphics, captions & SFX rendered.",
        }
    d = _as_dict(item)
    steps = d.get("step_by_step_instructions")
    if isinstance(steps, str): steps = [steps]
    elif not isinstance(steps, list): steps = ["Open exported MP4 in VN and finish at this timestamp."]
    return {
        "task_name": str(d.get("task_name") or "VN Final Touch"),
        "status": str(d.get("status") or "not_executed"),
        "reason": str(d.get("reason") or "Not supported directly in local FFmpeg."),
        "timeline_position_sec": round(max(0.0, _num(d.get("timeline_position_sec"), fallback_ts)), 2),
        "recommended_app": str(d.get("recommended_app") or "VN Video Editor"),
        "vn_menu_path": str(d.get("vn_menu_path") or "VN -> FX / Keyframe"),
        "step_by_step_instructions": [str(x) for x in steps if x],
        "fallback_applied_in_render": str(d.get("fallback_applied_in_render") or "Base edit rendered cleanly."),
    }

def validate_plan(plan: Any, media_map: dict[str, dict[str, Any]]) -> dict[str, Any]:
    if not isinstance(plan, dict):
        return {"valid": False, "plan": {}, "warnings": [], "errors": ["AI plan was not a valid JSON object."]}

    s = deepcopy(plan)
    warnings, errors = [], []
    unsupported = [_norm_vn_item(u) for u in _as_list(s.get("unsupported_operations"))]

    st = _as_dict(s.get("settings"))
    aspect = str(st.get("aspect_ratio") or "9:16")
    dims = {"9:16": (720, 1280), "1:1": (720, 720), "4:5": (720, 900), "16:9": (1280, 720)}
    if aspect not in dims: aspect = "9:16"
    dw, dh = dims[aspect]
    s["settings"] = {
        "aspect_ratio": aspect, "width": dw, "height": dh,
        "fps": max(20, min(30, int(_num(st.get("fps"), 24)))),
        "crf": max(18, min(26, int(_num(st.get("crf"), 21)))),
        "target_lufs": max(-24.0, min(-8.0, _num(st.get("target_lufs"), -14.0))),
    }
    s["caption_style"] = _as_dict(s.get("caption_style")) or {
        "font_family": "Montserrat ExtraBold", "primary_color_hex": "#FFFFFF",
        "highlight_color_hex": "#FACC15", "vertical_position_pct": 0.78,
    }

    raw_video_ids = [k for k, v in media_map.items() if _as_dict(v).get("role") == "raw_video" and Path(v.get("file_path", "")).exists()]
    music_ids = [k for k, v in media_map.items() if _as_dict(v).get("role") == "music" and Path(v.get("file_path", "")).exists()]

    vtrack = _as_list(s.get("video_track"))
    if not vtrack or not raw_video_ids:
        return {"valid": False, "plan": s, "warnings": warnings, "errors": ["No valid video clips found in plan."]}

    cursor, clean_v = 0.0, []
    for idx, raw_clip in enumerate(vtrack):
        if not isinstance(raw_clip, dict): continue
        clip = dict(raw_clip)
        aid = str(clip.get("media_asset_id") or "")
        if aid not in media_map or media_map[aid].get("role") != "raw_video":
            aid = raw_video_ids[idx % len(raw_video_ids)]
            clip["media_asset_id"] = aid
        asset = media_map[aid]
        if not Path(asset["file_path"]).exists(): continue

        meta = _as_dict(asset.get("metadata"))
        dur = max(0.3, _num(meta.get("duration"), 2.0))
        in_s = max(0.0, _num(clip.get("source_in_sec"), 0.0))
        out_s = min(dur, _num(clip.get("source_out_sec"), dur))
        if out_s <= in_s + 0.15: in_s, out_s = 0.0, dur

        speed = max(0.5, min(3.0, _num(clip.get("speed"), 1.0)))
        clip.update({
            "clip_id": str(clip.get("clip_id") or f"clip_{len(clean_v)+1}"),
            "source_path": asset["file_path"], "has_audio": bool(meta.get("has_audio", False)),
            "source_in_sec": round(in_s, 3), "source_out_sec": round(out_s, 3),
            "speed": round(speed, 2),
            "reframe_x_offset": max(-1.0, min(1.0, _num(clip.get("reframe_x_offset"), 0.0))),
        })

        tr_raw = clip.get("transition_in")
        tr_key = str(tr_raw).lower().strip() if tr_raw else ""
        tr = TRANSITION_ALIASES.get(tr_key, tr_key if tr_key else None)
        td = _num(clip.get("transition_duration_sec"), 0.0)
        if len(clean_v) == 0 or not tr:
            clip["transition_in"], clip["transition_duration_sec"] = None, 0.0
        elif tr not in SUPPORTED_XFADES:
            unsupported.append(_norm_vn_item({
                "task_name": f"Custom Transition: {tr}", "status": "partially_executed",
                "reason": f"'{tr}' is not in local FFmpeg xfade.", "timeline_position_sec": round(cursor, 2),
                "vn_menu_path": "VN -> (+) Transition Box",
                "step_by_step_instructions": [f"Split at {cursor:.1f}s in VN and apply '{tr}' transition."],
                "fallback_applied_in_render": "Applied smooth 'fade' transition instead.",
            }, cursor))
            clip["transition_in"], clip["transition_duration_sec"] = "fade", min(0.35, td or 0.22)
        else:
            clip["transition_in"] = tr
            clip["transition_duration_sec"] = max(0.1, min(0.8, td or 0.22))

        valid_fx = []
        for eff in _as_list(clip.get("effects")):
            if isinstance(eff, str): eff = {"op": eff, "params": {}}
            if not isinstance(eff, dict): continue
            op = str(eff.get("op") or "").strip().lower()
            params = _as_dict(eff.get("params"))
            if op == "lut3d":
                lname = str(params.get("name") or "clean_pro").lower()
                if lname not in SUPPORTED_LUTS: lname = "clean_pro"
                valid_fx.append({"op": "lut3d", "params": {"name": lname}})
            elif op in SUPPORTED_EFFECT_OPS:
                valid_fx.append({"op": op, "params": params})
            elif op:
                menu, steps = VN_GUIDES.get(op, ("VN -> FX / Filter", [f"Move playhead to {cursor:.1f}s in VN and apply '{op}'."]))
                unsupported.append(_norm_vn_item({
                    "task_name": op.replace("_", " ").title(), "status": "not_executed",
                    "reason": f"'{op}' cannot be executed directly by local FFmpeg.",
                    "timeline_position_sec": round(cursor, 2), "vn_menu_path": menu,
                    "step_by_step_instructions": steps, "fallback_applied_in_render": "Remaining pro edits rendered.",
                }, cursor))
        clip["effects"] = valid_fx
        clean_v.append(clip)
        eff_dur = (out_s - in_s) / speed
        cursor += max(0.0, eff_dur - (clip["transition_duration_sec"] if clip["transition_in"] else 0.0))

    if not clean_v:
        return {"valid": False, "plan": s, "warnings": warnings, "errors": ["No valid clips after sanitization."]}

    s["video_track"] = clean_v
    s["estimated_duration_sec"] = round(cursor, 2)

    clean_mg = []
    for mg in _as_list(s.get("mograph_overlays"))[:12]:
        if not isinstance(mg, dict): continue
        m = dict(mg)
        tpl = str(m.get("template") or "glow_title_box")
        if tpl not in SUPPORTED_MOGRAPH_TEMPLATES: tpl = "glow_title_box"
        theme = str(m.get("theme") or "crimson").lower()
        if theme not in SUPPORTED_THEMES: theme = "crimson"
        st_s = max(0.0, min(max(0.0, cursor - 0.8), _num(m.get("start_sec"), 0.0)))
        en_s = min(cursor, max(st_s + 0.9, _num(m.get("end_sec"), st_s + 2.5)))
        if en_s - st_s < 0.8: continue
        m["template"], m["theme"] = tpl, theme
        m["start_sec"], m["end_sec"] = round(st_s, 2), round(en_s, 2)
        m["title"], m["subtitle"] = str(m.get("title") or ""), str(m.get("subtitle") or "")
        if "values" in m:
            m["values"] = [max(0.1, min(1.0, _num(x, 0.5))) for x in _as_list(m.get("values"))[:7]] or [0.35, 0.6, 0.85, 0.45]
        if "cards" in m:
            norm_cards = []
            for ci, c in enumerate(_as_list(m.get("cards"))[:3]):
                if isinstance(c, str):
                    norm_cards.append({"icon": "star", "label": c, "appear_offset_sec": round(ci * 1.0, 2)})
                elif isinstance(c, dict):
                    norm_cards.append({"icon": str(c.get("icon") or "star"), "label": str(c.get("label") or f"Point {ci+1}"),
                                       "appear_offset_sec": max(0.0, _num(c.get("appear_offset_sec"), ci * 1.0))})
            m["cards"] = norm_cards
        clean_mg.append(m)
    s["mograph_overlays"] = clean_mg

    clean_sfx = []
    for ev in _as_list(s.get("sfx_events"))[:20]:
        if isinstance(ev, str): ev = {"sfx": ev, "time_sec": 0.3, "volume_db": -5.0}
        if not isinstance(ev, dict): continue
        name = str(ev.get("sfx") or "pop").lower().strip()
        if name in SUPPORTED_SFX and (STORAGE_DIR / "sfx" / f"{name}.wav").exists():
            ts = max(0.0, min(max(0.0, cursor - 0.1), _num(ev.get("time_sec"), 0.0)))
            clean_sfx.append({"sfx": name, "time_sec": round(ts, 2), "volume_db": max(-24.0, min(3.0, _num(ev.get("volume_db"), -5.0)))})
    s["sfx_events"] = clean_sfx

    clean_a = []
    for at in _as_list(s.get("audio_tracks")):
        if not isinstance(at, dict): continue
        a = dict(at)
        aid = str(a.get("media_asset_id") or "")
        if aid in media_map: a["source_path"] = media_map[aid]["file_path"]
        elif a.get("role") == "music" and music_ids: a["source_path"] = media_map[music_ids[0]]["file_path"]
        if a.get("source_path") and Path(a["source_path"]).exists():
            a["source_in_sec"] = max(0.0, _num(a.get("source_in_sec"), 0.0))
            a["volume_db"] = max(-36.0, min(6.0, _num(a.get("volume_db"), -16.0)))
            clean_a.append(a)
    if not clean_a and music_ids:
        clean_a.append({"track_id": "bgm_1", "role": "music", "source_path": media_map[music_ids[0]]["file_path"],
                        "source_in_sec": 0.0, "volume_db": -16.0, "duck_against_dialogue": True})
    s["audio_tracks"] = clean_a

    clean_caps = []
    for cap in _as_list(s.get("captions")):
        if not isinstance(cap, dict): continue
        c = dict(cap)
        c["start_sec"] = max(0.0, _num(c.get("start_sec"), 0.0))
        c["end_sec"] = max(c["start_sec"] + 0.3, _num(c.get("end_sec"), c["start_sec"] + 1.5))
        c["text"] = str(c.get("text") or "")
        c["words"] = [w for w in _as_list(c.get("words")) if isinstance(w, dict)]
        if c["text"] or c["words"]: clean_caps.append(c)
    s["captions"] = clean_caps
    s["unsupported_operations"] = unsupported
    return {"valid": True, "plan": s, "warnings": warnings, "errors": errors}
