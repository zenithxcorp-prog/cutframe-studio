import threading
import traceback
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from flask import Flask, jsonify, request, send_file, send_from_directory
from werkzeug.utils import secure_filename

from analyzer import analyze_audio_stats, detect_music_beats, full_reference_analysis, probe_media
from db import STORAGE_DIR, _now, decrypt_secret, encrypt_secret, from_json, get_conn, init_db, mask_key, new_id, to_json
from engine import compile_and_render
from planner import build_style_profile, generate_auto_pro_plan, generate_or_revise_plan
from providers import test_provider_connection
from validator import validate_plan

app = Flask(__name__, static_folder="static")
init_db()
with get_conn() as _c:
    _c.execute("""
        CREATE TABLE IF NOT EXISTS magic_jobs (
            id TEXT PRIMARY KEY, status TEXT DEFAULT 'queued', progress INTEGER DEFAULT 0,
            message TEXT DEFAULT '', style_json TEXT DEFAULT '{}', plan_json TEXT DEFAULT '{}',
            vn_guide_json TEXT DEFAULT '[]', qa_json TEXT DEFAULT '{}',
            output_path TEXT DEFAULT '', log TEXT DEFAULT '', created_at TEXT NOT NULL
        )
    """)

EXECUTOR = ThreadPoolExecutor(max_workers=1)
RENDER_LOCK = threading.Lock()

def _active_prov():
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM providers WHERE is_active = 1 LIMIT 1").fetchone()
    return (dict(r), decrypt_secret(r["api_key_enc"])) if r else (None, "")

def _save_gemini_key(api_key: str, model: str = "gemini-2.5-flash"):
    api_key = (api_key or "").strip()
    if not api_key:
        return
    with get_conn() as conn:
        conn.execute("UPDATE providers SET is_active = 0")
        row = conn.execute("SELECT id FROM providers WHERE provider_type = 'gemini' LIMIT 1").fetchone()
        if row:
            conn.execute("UPDATE providers SET api_key_enc=?, vision_model=?, text_model=?, is_active=1 WHERE id=?",
                         (encrypt_secret(api_key), model, model, row["id"]))
        else:
            conn.execute("INSERT INTO providers VALUES (?, 'Gemini AI', 'gemini', ?, '', ?, ?, 1, ?)",
                         (new_id(), encrypt_secret(api_key), model, model, _now()))

@app.route("/")
def index():
    return send_from_directory("static", "index.html")

@app.route("/api/gemini-key", methods=["GET", "POST", "DELETE"])
def gemini_key_route():
    if request.method == "DELETE":
        with get_conn() as conn:
            conn.execute("DELETE FROM providers WHERE provider_type = 'gemini'")
        return jsonify({"ok": True})
    if request.method == "GET":
        prov, key = _active_prov()
        if not prov or not key:
            return jsonify({"has_key": False, "masked": "", "model": "gemini-2.5-flash"})
        return jsonify({"has_key": True, "masked": mask_key(key), "model": prov.get("vision_model", "gemini-2.5-flash")})

    d = request.json or {}
    key = (d.get("api_key") or "").strip()
    model = (d.get("model") or "gemini-2.5-flash").strip()
    if key:
        _save_gemini_key(key, model)
    prov, active_key = _active_prov()
    if not prov or not active_key:
        return jsonify({"ok": False, "error": "Please enter a Gemini API key."}), 400
    if d.get("test", True):
        res = test_provider_connection(prov, active_key)
        return jsonify({"ok": res.get("ok", False), "masked": mask_key(active_key), "error": res.get("error", "")})
    return jsonify({"ok": True, "masked": mask_key(active_key)})

@app.route("/api/styles", methods=["GET"])
def list_styles():
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM style_profiles ORDER BY updated_at DESC").fetchall()
    return jsonify([{"id": r["id"], "name": r["name"], "profile": from_json(r["profile_json"], {}), "updated_at": r["updated_at"]} for r in rows])

@app.route("/api/styles/<sid>", methods=["DELETE"])
def del_style(sid):
    with get_conn() as conn:
        conn.execute("DELETE FROM style_profiles WHERE id = ?", (sid,))
    return jsonify({"ok": True})

def _upd_job(jid: str, **kw):
    cols = ", ".join(f"{k}=?" for k in kw)
    vals = list(kw.values()) + [jid]
    with get_conn() as conn:
        conn.execute(f"UPDATE magic_jobs SET {cols} WHERE id=?", vals)

def _attach_options(plan: dict, media_assets: list, aspect_override: str, vn_in_video: bool) -> dict:
    if aspect_override in ("9:16", "16:9", "1:1", "4:5"):
        plan.setdefault("settings", {})["aspect_ratio"] = aspect_override
    if vn_in_video:
        mgs = list(plan.get("mograph_overlays") or [])
        for item in (plan.get("unsupported_operations") or [])[:4]:
            if not isinstance(item, dict): continue
            ts = float(item.get("timeline_position_sec") or 0.5)
            steps = item.get("step_by_step_instructions") or ["Finish in VN"]
            short_step = str(steps[0]) if isinstance(steps, list) and steps else str(steps)
            mgs.append({
                "template": "floating_callout", "theme": "amber",
                "start_sec": ts, "end_sec": ts + 3.0,
                "title": f"VN: {str(item.get('task_name', ''))[:20]} - {short_step[:34]}",
                "flash_entry": False,
            })
        plan["mograph_overlays"] = mgs
    return validate_plan(plan, {m["id"]: m for m in media_assets})["plan"]

def _finish_render(jid: str, plan: dict, style_info: dict):
    _upd_job(jid, style_json=to_json(style_info), plan_json=to_json(plan), vn_guide_json=to_json(plan.get("unsupported_operations", [])))
    def on_prog(p, msg):
        _upd_job(jid, progress=min(98, 55 + int((p / 100.0) * 43)), message=f"Rendering: {msg}")
    with RENDER_LOCK:
        out = compile_and_render(plan, jid, on_prog)
    if not out.get("ok"):
        _upd_job(jid, status="failed", progress=0, message="FFmpeg render failed. Expand Diagnostics below.", log=out.get("log", ""))
        return
    _upd_job(
        jid, status="completed", progress=100,
        message="Export complete.", output_path=out["output_path"],
        qa_json=to_json(out.get("qa", {})),
        vn_guide_json=to_json(out.get("unsupported_operations", plan.get("unsupported_operations", []))),
        log=out.get("log", ""),
    )

def _run_magic_job(jid, sample_path, sample_name, style_id, raw_path, raw_name, music_path, music_name, instruction, aspect_override, vn_in_video):
    try:
        prov, key = _active_prov()
        style_prof = None
        if sample_path:
            _upd_job(jid, status="running", progress=14, message="Measuring reference cuts, color & audio...")
            ref_analysis = full_reference_analysis(sample_path, f"s_{jid[:8]}")
            style_prof = build_style_profile([ref_analysis], prov, key, sample_path=sample_path)
            sid, now = new_id(), _now()
            sname = sample_name.rsplit(".", 1)[0][:32] or "Sample Style"
            with get_conn() as conn:
                conn.execute("INSERT INTO style_profiles VALUES (?, ?, 1, ?, ?, ?)", (sid, sname, to_json(style_prof), now, now))
        elif style_id:
            _upd_job(jid, status="running", progress=15, message="Loading saved style profile...")
            with get_conn() as conn:
                sr = conn.execute("SELECT profile_json FROM style_profiles WHERE id=?", (style_id,)).fetchone()
            if sr:
                loaded = from_json(sr["profile_json"], None)
                style_prof = loaded if isinstance(loaded, dict) else None

        _upd_job(jid, progress=28, message="Inspecting raw video & detecting silences...")
        raw_meta = probe_media(raw_path)
        if not raw_meta.get("has_video"):
            _upd_job(jid, status="failed", progress=0, message="Invalid raw video file.")
            return
        if raw_meta.get("has_audio"):
            raw_meta["silences"] = analyze_audio_stats(raw_path).get("silence_segments", [])

        media_assets = [{"id": "raw_1", "role": "raw_video", "filename": raw_name, "file_path": raw_path, "metadata": raw_meta}]
        if music_path:
            m_meta = probe_media(music_path)
            m_meta.update(detect_music_beats(music_path))
            media_assets.append({"id": "bgm_1", "role": "music", "filename": music_name, "file_path": music_path, "metadata": m_meta})

        _upd_job(jid, progress=42, message="Gemini AI is watching your video(s) & directing the edit...")
        res = generate_or_revise_plan(media_assets, style_prof, instruction, None, [], prov, key, sample_path=sample_path)
        if not res["valid"]:
            _upd_job(jid, status="failed", progress=0, message="; ".join(res.get("errors", ["Planning failed."])))
            return
        plan = _attach_options(res["plan"], media_assets, aspect_override, vn_in_video)
        _finish_render(jid, plan, style_prof if isinstance(style_prof, dict) else {})
    except Exception as exc:
        _upd_job(jid, status="failed", progress=0, message=f"Pipeline error: {exc}", log=traceback.format_exc())

def _run_auto_pro_job(jid, raw_items, music_path, music_name, pro_preset, instruction, aspect_override, vn_in_video):
    try:
        prov, key = _active_prov()
        _upd_job(jid, status="running", progress=18, message="Inspecting raw clips & audio silences...")
        media_assets = []
        for idx, (rpath, rname) in enumerate(raw_items):
            meta = probe_media(rpath)
            if not meta.get("has_video"):
                continue
            if meta.get("has_audio"):
                meta["silences"] = analyze_audio_stats(rpath).get("silence_segments", [])
            media_assets.append({"id": f"raw_{idx+1}", "role": "raw_video", "filename": rname, "file_path": rpath, "metadata": meta})

        if not media_assets:
            _upd_job(jid, status="failed", progress=0, message="No valid raw video clips found.")
            return
        if music_path:
            m_meta = probe_media(music_path)
            m_meta.update(detect_music_beats(music_path))
            media_assets.append({"id": "bgm_1", "role": "music", "filename": music_name, "file_path": music_path, "metadata": m_meta})

        _upd_job(jid, progress=40, message="Gemini AI is watching your footage & building a Pro Edit...")
        res = generate_auto_pro_plan(media_assets, pro_preset, instruction, aspect_override, prov, key)
        if not res["valid"]:
            _upd_job(jid, status="failed", progress=0, message="; ".join(res.get("errors", ["Planning failed."])))
            return
        plan = _attach_options(res["plan"], media_assets, aspect_override, vn_in_video)
        style_info = {"mode": "auto_pro", "chosen_pro_style": plan.get("chosen_pro_style", pro_preset), "style_summary": plan.get("story_summary", "")}
        _finish_render(jid, plan, style_info)
    except Exception as exc:
        _upd_job(jid, status="failed", progress=0, message=f"Pipeline error: {exc}", log=traceback.format_exc())

@app.route("/api/magic-edit", methods=["POST"])
def magic_edit():
    raw_f = request.files.get("raw_video")
    if not raw_f or not raw_f.filename:
        return jsonify({"error": "Select a raw video to edit."}), 400
    if (request.form.get("gemini_api_key") or "").strip():
        _save_gemini_key(request.form.get("gemini_api_key"))

    jid = new_id()
    raw_name = secure_filename(raw_f.filename)
    raw_path = str(STORAGE_DIR / "uploads" / f"raw_{jid[:8]}_{raw_name}")
    raw_f.save(raw_path)

    sample_f = request.files.get("sample_video")
    sample_path, sample_name = None, ""
    if sample_f and sample_f.filename:
        sample_name = secure_filename(sample_f.filename)
        sample_path = str(STORAGE_DIR / "uploads" / f"smp_{jid[:8]}_{sample_name}")
        sample_f.save(sample_path)

    style_id = (request.form.get("style_profile_id") or "").strip() or None
    if not sample_path and not style_id:
        return jsonify({"error": "Upload a reference sample video or choose a saved style."}), 400

    music_f = request.files.get("music_file")
    music_path, music_name = None, ""
    if music_f and music_f.filename:
        music_name = secure_filename(music_f.filename)
        music_path = str(STORAGE_DIR / "uploads" / f"bgm_{jid[:8]}_{music_name}")
        music_f.save(music_path)

    instr = (request.form.get("instruction") or "Replicate the reference video's editing style cleanly on this raw footage.").strip()
    aspect = (request.form.get("aspect_ratio") or "auto").strip()
    vn_in_video = request.form.get("vn_in_video") == "1"

    with get_conn() as conn:
        conn.execute("INSERT INTO magic_jobs (id, status, progress, message, created_at) VALUES (?, 'queued', 5, 'Queued for V4 Style Transfer...', ?)", (jid, _now()))
    EXECUTOR.submit(_run_magic_job, jid, sample_path, sample_name, style_id, raw_path, raw_name, music_path, music_name, instr, aspect, vn_in_video)
    return jsonify({"ok": True, "job_id": jid})

@app.route("/api/auto-pro-edit", methods=["POST"])
def auto_pro_edit():
    raw_files = [f for f in request.files.getlist("raw_videos") if f and f.filename]
    if not raw_files:
        return jsonify({"error": "Select at least one raw video clip."}), 400
    if (request.form.get("gemini_api_key") or "").strip():
        _save_gemini_key(request.form.get("gemini_api_key"))

    jid = new_id()
    raw_items = []
    for idx, rf in enumerate(raw_files):
        rname = secure_filename(rf.filename)
        rpath = str(STORAGE_DIR / "uploads" / f"ap_{jid[:8]}_{idx}_{rname}")
        rf.save(rpath)
        raw_items.append((rpath, rname))

    music_f = request.files.get("music_file")
    music_path, music_name = None, ""
    if music_f and music_f.filename:
        music_name = secure_filename(music_f.filename)
        music_path = str(STORAGE_DIR / "uploads" / f"abgm_{jid[:8]}_{music_name}")
        music_f.save(music_path)

    pro_preset = (request.form.get("pro_preset") or "auto_best").strip()
    instr = (request.form.get("instruction") or "Create the strongest professional edit for this footage.").strip()
    aspect = (request.form.get("aspect_ratio") or "auto").strip()
    vn_in_video = request.form.get("vn_in_video") == "1"

    with get_conn() as conn:
        conn.execute("INSERT INTO magic_jobs (id, status, progress, message, created_at) VALUES (?, 'queued', 5, 'Queued for V4 Auto Pro Edit...', ?)", (jid, _now()))
    EXECUTOR.submit(_run_auto_pro_job, jid, raw_items, music_path, music_name, pro_preset, instr, aspect, vn_in_video)
    return jsonify({"ok": True, "job_id": jid})

@app.route("/api/magic-job/<jid>", methods=["GET"])
def magic_job_status(jid):
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM magic_jobs WHERE id=?", (jid,)).fetchone()
    if not r:
        return jsonify({"error": "Job not found"}), 404
    return jsonify({
        "id": r["id"], "status": r["status"], "progress": r["progress"], "message": r["message"],
        "style": from_json(r["style_json"], {}), "plan": from_json(r["plan_json"], {}),
        "vn_guide": from_json(r["vn_guide_json"], []), "qa": from_json(r["qa_json"], {}),
        "log": r["log"], "video_url": f"/api/magic-job/{jid}/file" if r["output_path"] else None,
    })

@app.route("/api/magic-job/<jid>/file", methods=["GET"])
def magic_job_file(jid):
    with get_conn() as conn:
        r = conn.execute("SELECT output_path FROM magic_jobs WHERE id=?", (jid,)).fetchone()
    if not r or not r["output_path"] or not Path(r["output_path"]).exists():
        return jsonify({"error": "Video file missing"}), 404
    return send_file(r["output_path"], mimetype="video/mp4", as_attachment=request.args.get("dl") == "1")

if __name__ == "__main__":
    print("\n=== CUTLAB STUDIO V4 (NATIVE VIDEO + LIVE VN DIRECTOR) RUNNING: http://127.0.0.1:8000 ===\n")
    app.run(host="0.0.0.0", port=8000, debug=False, threaded=True)
