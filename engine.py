import subprocess
from pathlib import Path
from typing import Any, Callable
from analyzer import probe_media
from db import STORAGE_DIR
from mograph import render_mograph_clip

_FILTER_CACHE: dict[str, bool] = {}

def _has_filter(name: str) -> bool:
    if name in _FILTER_CACHE:
        return _FILTER_CACHE[name]
    r = subprocess.run(["ffmpeg", "-hide_banner", "-filters"], capture_output=True, text=True, check=False)
    ok = f" {name} " in r.stdout
    _FILTER_CACHE[name] = ok
    return ok

def _ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h, m, s = int(sec // 3600), int((sec % 3600) // 60), int(sec % 60)
    cs = min(99, int(round((sec - int(sec)) * 100)))
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

def _hex_bgr(hex_c: str) -> str:
    h = hex_c.lstrip("#")
    return f"&H00{h[4:6]}{h[2:4]}{h[0:2]}".upper() if len(h) == 6 else "&H00FFFFFF"

def generate_ass_file(plan: dict[str, Any], job_id: str) -> Path | None:
    caps = plan.get("captions") or []
    if not caps:
        return None
    st, cs = plan.get("settings", {}), plan.get("caption_style") or {}
    w, h = int(st.get("width", 720)), int(st.get("height", 1280))
    font = "Montserrat ExtraBold" if (STORAGE_DIR / "fonts" / "Montserrat-ExtraBold.ttf").exists() else cs.get("font_family", "DejaVu Sans")
    fsize = int(cs.get("font_size_px", max(38, int(h * 0.048))))
    pri = _hex_bgr(cs.get("primary_color_hex", "#FFFFFF"))
    hi = _hex_bgr(cs.get("highlight_color_hex", "#FACC15"))
    out = _hex_bgr(cs.get("outline_color_hex", "#000000"))
    mv = int(h * (1.0 - float(cs.get("vertical_position_pct", 0.78))))
    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {w}", f"PlayResY: {h}", "WrapStyle: 2", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Default,{font},{fsize},{pri},{hi},{out},&H88000000,-1,0,0,0,100,100,0,0,1,4,2,2,34,34,{mv},1",
        "", "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    pop_anim = "{\\fscx114\\fscy114\\t(0,95,\\fscx100\\fscy100)}"
    for cap in caps:
        words = cap.get("words") or []
        if words:
            body = pop_anim + " ".join(
                f"{{\\c{hi}\\b1}}{str(wd.get('word','')).replace('{','').replace('}','').upper()}{{\\c{pri}}}"
                if wd.get("is_keyword") else str(wd.get("word", "")).replace("{", "").replace("}", "").upper()
                for wd in words
            )
        else:
            body = pop_anim + str(cap.get("text", "")).replace("\n", "\\N").upper()
        lines.append(f"Dialogue: 0,{_ass_time(float(cap.get('start_sec',0)))},{_ass_time(float(cap.get('end_sec',1.5)))},Default,,0,0,0,,{body}")
    p = STORAGE_DIR / "subtitles" / f"{job_id}.ass"
    p.write_text("\n".join(lines), encoding="utf-8")
    return p

def _atempo_chain(speed: float) -> str:
    nodes, rem = [], speed
    while rem > 2.0: nodes.append("atempo=2.0"); rem /= 2.0
    while rem < 0.5: nodes.append("atempo=0.5"); rem /= 0.5
    nodes.append(f"atempo={rem:.4f}")
    return ",".join(nodes)

def compile_and_render(plan: dict[str, Any], job_id: str, on_progress: Callable[[int, str], None]) -> dict[str, Any]:
    vtrack, st = plan["video_track"], plan["settings"]
    w, h, fps = int(st["width"]), int(st["height"]), int(st.get("fps", 24))
    crf, lufs = int(st.get("crf", 21)), float(st.get("target_lufs", -14.0))
    out_path = STORAGE_DIR / "renders" / f"export_{job_id}.mp4"

    mg_items = []
    overlays = plan.get("mograph_overlays") or []
    for idx, mg in enumerate(overlays):
        on_progress(10 + int((idx / max(1, len(overlays))) * 22), f"Rendering graphic {idx+1}/{len(overlays)} ({mg.get('template')})...")
        p = render_mograph_clip(mg, w, h, fps, f"{job_id[:8]}_{idx}")
        if p:
            mg_items.append((mg, p))

    ass_path = generate_ass_file(plan, job_id)
    burn_ass = ass_path is not None and _has_filter("ass")
    can_lut = _has_filter("lut3d")

    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "info", "-threads", "0"]
    fp: list[str] = []
    for c in vtrack:
        cmd.extend(["-i", c["source_path"]])

    next_idx = len(vtrack)
    music = next((a for a in (plan.get("audio_tracks") or []) if a.get("role") == "music"), None)
    m_idx = None
    if music:
        m_idx = next_idx
        cmd.extend(["-i", music["source_path"]])
        next_idx += 1

    mg_inputs = []
    for mg, path in mg_items:
        mg_inputs.append((next_idx, mg))
        cmd.extend(["-i", str(path)])
        next_idx += 1

    sfx_inputs = []
    for ev in plan.get("sfx_events") or []:
        sp = STORAGE_DIR / "sfx" / f"{ev['sfx']}.wav"
        if sp.exists():
            sfx_inputs.append((next_idx, ev))
            cmd.extend(["-i", str(sp)])
            next_idx += 1

    durs = []
    for i, c in enumerate(vtrack):
        in_s, out_s, sp = c["source_in_sec"], c["source_out_sec"], c["speed"]
        ed = (out_s - in_s) / sp
        durs.append(ed)
        vf = [f"trim=start={in_s:.4f}:end={out_s:.4f}", "setpts=PTS-STARTPTS"]
        if abs(sp - 1.0) > 0.01:
            vf.append(f"setpts=PTS/{sp:.4f}")
        bias = (float(c.get("reframe_x_offset", 0.0)) + 1.0) / 2.0
        vf += [f"scale={w}:{h}:force_original_aspect_ratio=increase", f"crop={w}:{h}:(iw-{w})*{bias:.3f}:(ih-{h})/2"]

        for eff in c.get("effects") or []:
            op, p = eff.get("op"), eff.get("params") or {}
            if op == "punch_zoom":
                zf = max(1.04, min(1.6, float(p.get("factor", 1.14))))
                vf += [f"scale={int(w*zf)}:{int(h*zf)}", f"crop={w}:{h}:(iw-{w})/2:(ih-{h})/2"]
            elif op in ("smooth_zoom", "ken_burns"):
                zw, zh = int(w * 1.10), int(h * 1.10)
                vf += [f"scale={zw}:{zh}", f"crop={w}:{h}:'(iw-ow)/2+sin(t*0.9)*14':'(ih-oh)/2+cos(t*0.7)*10'"]
            elif op == "lut3d":
                lfile = STORAGE_DIR / "luts" / f"{p.get('name','clean_pro')}.cube"
                if can_lut and lfile.exists():
                    esc_l = str(lfile.resolve()).replace(":", "\\:")
                    vf.append(f"lut3d=file='{esc_l}'")
                else:
                    vf.append("eq=contrast=1.12:saturation=1.14")
            elif op == "color_eq":
                vf.append(f"eq=brightness={float(p.get('brightness',0)):.3f}:contrast={float(p.get('contrast',1)):.3f}:saturation={float(p.get('saturation',1)):.3f}")
            elif op == "vignette": vf.append(f"vignette=angle={float(p.get('angle',0.42)):.3f}")
            elif op == "film_grain": vf.append(f"noise=alls={int(p.get('strength',7))}:allf=t+u")
            elif op == "sharpen": vf.append("unsharp=5:5:0.75:3:3:0.35")
            elif op == "gaussian_blur": vf.append(f"gblur=sigma={float(p.get('sigma',2.0)):.2f}")
            elif op == "mirror_h": vf.append("hflip")

        vf += [f"fps={fps}", "format=yuv420p", "setsar=1", "settb=AVTB"]
        fp.append(f"[{i}:v]{','.join(vf)}[v{i}]")

        if c.get("has_audio"):
            af = [
                f"atrim=start={in_s:.4f}:end={out_s:.4f}", "asetpts=PTS-STARTPTS",
                "highpass=f=85", "equalizer=f=3200:t=q:w=1.6:g=2.5",
                "aformat=sample_rates=48000:channel_layouts=stereo",
            ]
            if abs(sp - 1.0) > 0.01: af.append(_atempo_chain(sp))
            fp.append(f"[{i}:a]{','.join(af)}[a{i}]")
        else:
            fp.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={ed:.4f},asetpts=PTS-STARTPTS[a{i}]")

    cv, ca, total = "v0", "a0", durs[0]
    for i in range(1, len(vtrack)):
        c, nv, na = vtrack[i], f"vx{i}", f"ax{i}"
        tr, td = c.get("transition_in"), float(c.get("transition_duration_sec") or 0.0)
        if tr and td > 0.0:
            td = min(td, durs[i] * 0.42, total * 0.42)
            fp.append(f"[{cv}][v{i}]xfade=transition={tr}:duration={td:.4f}:offset={max(0.0, total - td):.4f}[{nv}]")
            fp.append(f"[{ca}][a{i}]acrossfade=d={td:.4f}[{na}]")
            total += durs[i] - td
        else:
            fp.append(f"[{cv}][v{i}]concat=n=2:v=1:a=0[{nv}]")
            fp.append(f"[{ca}][a{i}]concat=n=2:v=0:a=1[{na}]")
            total += durs[i]
        cv, ca = nv, na

    for k, (inp_i, mg) in enumerate(mg_inputs):
        s_t, e_t = float(mg["start_sec"]), float(mg["end_sec"])
        fp.append(f"[{inp_i}:v]setpts=PTS-STARTPTS+{s_t:.3f}/TB[mgs{k}]")
        fp.append(f"[{cv}][mgs{k}]overlay=0:0:eof_action=pass:enable='between(t,{s_t:.3f},{e_t:.3f})'[vmg{k}]")
        cv = f"vmg{k}"

    if burn_ass and ass_path:
        esc_a = str(ass_path.resolve()).replace(":", "\\:")
        esc_fd = str((STORAGE_DIR / "fonts").resolve()).replace(":", "\\:")
        fp.append(f"[{cv}]ass=filename='{esc_a}':fontsdir='{esc_fd}'[v_sub]")
        cv = "v_sub"

    if music and m_idx is not None:
        mf = [
            f"atrim=start={float(music.get('source_in_sec',0)):.4f}:duration={total:.4f}",
            "asetpts=PTS-STARTPTS", f"volume={float(music.get('volume_db',-16)):.1f}dB",
            "aformat=sample_rates=48000:channel_layouts=stereo", "afade=t=in:d=0.5",
            f"afade=t=out:st={max(0.0, total - 1.2):.2f}:d=1.2",
        ]
        fp.append(f"[{m_idx}:a]{','.join(mf)}[bg_raw]")
        if music.get("duck_against_dialogue", True):
            fp.append(f"[{ca}]asplit=2[dlg_m][dlg_s]")
            fp.append("[bg_raw][dlg_s]sidechaincompress=threshold=0.03:ratio=5:attack=35:release=250[bg_d]")
            fp.append("[dlg_m][bg_d]amix=inputs=2:duration=first:normalize=0[a_mix]")
        else:
            fp.append(f"[{ca}][bg_raw]amix=inputs=2:duration=first:normalize=0[a_mix]")
        ca = "a_mix"

    if sfx_inputs:
        sfx_labels = [f"[{ca}]"]
        for k, (inp_i, ev) in enumerate(sfx_inputs):
            ms = int(round(float(ev["time_sec"]) * 1000))
            fp.append(f"[{inp_i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={float(ev['volume_db']):.1f}dB,adelay={ms}|{ms}[sfx{k}]")
            sfx_labels.append(f"[sfx{k}]")
        fp.append(f"{''.join(sfx_labels)}amix=inputs={len(sfx_labels)}:duration=first:normalize=0[a_sfx]")
        ca = "a_sfx"

    fp.append(f"[{ca}]loudnorm=I={lufs:.1f}:TP=-1.5:LRA=11[a_fin]")
    cmd += [
        "-filter_complex", ";".join(fp), "-map", f"[{cv}]", "-map", "[a_fin]",
        "-c:v", "libx264", "-preset", "ultrafast", "-tune", "fastdecode", "-crf", str(crf),
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out_path),
    ]

    on_progress(45, "Fast multi-thread FFmpeg render (LUT + captions + SFX)...")
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    logs = []
    for line in proc.stdout or []:
        logs.append(line.rstrip())
        if "time=" in line:
            on_progress(76, line.strip()[-100:])
    code = proc.wait()
    full_log = "\n".join(logs[-50:])
    if code != 0 or not out_path.exists():
        return {"ok": False, "error": "FFmpeg render failed", "log": full_log, "output_path": "", "qa": {}}

    qm = probe_media(str(out_path))
    qa = {
        "file_exists": True, "output_duration_sec": qm.get("duration", 0.0),
        "expected_duration_sec": round(total, 2),
        "resolution": f"{qm.get('width',0)}x{qm.get('height',0)}",
        "size_mb": qm.get("size_mb", 0.0), "has_audio": qm.get("has_audio", False),
        "mograph_count": len(mg_inputs), "sfx_count": len(sfx_inputs),
        "captions_burned": burn_ass, "passed": qm.get("duration", 0.0) > 0.2,
    }
    on_progress(100, "Pro render complete!")
    return {"ok": True, "output_path": str(out_path), "log": full_log, "qa": qa,
            "unsupported_operations": plan.get("unsupported_operations", [])}
