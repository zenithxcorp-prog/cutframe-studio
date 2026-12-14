import json
import re
import statistics
import subprocess
from pathlib import Path
from typing import Any
import numpy as np
from db import STORAGE_DIR

def run_cmd(cmd: list[str], timeout: int = 120) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)

def probe_media(file_path: str) -> dict[str, Any]:
    path = Path(file_path)
    res = run_cmd([
        "ffprobe", "-v", "quiet", "-print_format", "json",
        "-show_format", "-show_streams", str(path),
    ], timeout=25)
    if res.returncode != 0 or not res.stdout.strip():
        return {"error": "ffprobe failed", "duration": 0.0, "has_video": False, "has_audio": False}
    data = json.loads(res.stdout)
    fmt = data.get("format", {})
    streams = data.get("streams", [])
    v_s = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_s = next((s for s in streams if s.get("codec_type") == "audio"), None)
    dur = float(fmt.get("duration") or (v_s or {}).get("duration") or (a_s or {}).get("duration") or 0.0)
    fps = 30.0
    if v_s and v_s.get("r_frame_rate"):
        num, _, den = v_s["r_frame_rate"].partition("/")
        try:
            fps = round(float(num) / float(den or 1), 2)
        except Exception:
            fps = 30.0
    w = int(v_s.get("width", 0)) if v_s else 0
    h = int(v_s.get("height", 0)) if v_s else 0
    aspect = "16:9"
    if w and h:
        r = w / h
        if r < 0.75: aspect = "9:16"
        elif r < 0.9: aspect = "4:5"
        elif r < 1.15: aspect = "1:1"
    return {
        "duration": round(dur, 3), "width": w, "height": h, "fps": fps,
        "aspect_ratio": aspect, "has_video": v_s is not None, "has_audio": a_s is not None,
        "size_mb": round(path.stat().st_size / (1024 * 1024), 2) if path.exists() else 0.0,
    }

def detect_scenes(file_path: str, threshold: float = 0.27) -> list[float]:
    """5x faster scene cut detection using 160px downsampled 6fps stream."""
    res = run_cmd([
        "ffmpeg", "-hide_banner", "-threads", "0", "-i", file_path,
        "-vf", f"fps=6,scale=160:-1,select='gt(scene,{threshold})',showinfo",
        "-an", "-f", "null", "-",
    ], timeout=90)
    cuts = []
    for m in re.finditer(r"pts_time:([0-9]+\.?[0-9]*)", res.stderr):
        t = round(float(m.group(1)), 3)
        if not cuts or (t - cuts[-1]) >= 0.30:
            cuts.append(t)
    return cuts

def analyze_color_stats(file_path: str) -> dict[str, float]:
    res = run_cmd([
        "ffmpeg", "-hide_banner", "-threads", "0", "-i", file_path,
        "-vf", "fps=0.5,scale=160:-1,signalstats,metadata=print:file=-",
        "-an", "-f", "null", "-",
    ], timeout=60)
    y = [float(x) for x in re.findall(r"lavfi\.signalstats\.YAVG=([0-9.]+)", res.stdout)]
    sat = [float(x) for x in re.findall(r"lavfi\.signalstats\.SATAVG=([0-9.]+)", res.stdout)]
    u = [float(x) for x in re.findall(r"lavfi\.signalstats\.UAVG=([0-9.]+)", res.stdout)]
    v = [float(x) for x in re.findall(r"lavfi\.signalstats\.VAVG=([0-9.]+)", res.stdout)]
    avg_y = round(statistics.mean(y), 2) if y else 128.0
    avg_sat = round(statistics.mean(sat), 2) if sat else 40.0
    std_y = round(statistics.pstdev(y), 2) if len(y) > 1 else 15.0
    warmth = round(max(-1.0, min(1.0, (statistics.mean(v) - statistics.mean(u)) / 30.0)), 2) if u and v else 0.0
    return {
        "avg_luminance": avg_y, "luminance_spread": std_y,
        "avg_saturation": avg_sat, "warmth_bias": warmth,
        "suggested_eq_brightness": round(max(-0.18, min(0.18, (avg_y - 128.0) / 512.0)), 3),
        "suggested_eq_contrast": round(max(0.88, min(1.30, 1.0 + (std_y - 20.0) / 100.0)), 2),
        "suggested_eq_saturation": round(max(0.7, min(1.5, avg_sat / 42.0)), 2),
    }

def analyze_audio_stats(file_path: str) -> dict[str, Any]:
    """Single-pass combined volume + silence detection."""
    r = run_cmd([
        "ffmpeg", "-hide_banner", "-i", file_path,
        "-af", "volumedetect,silencedetect=noise=-34dB:d=0.45",
        "-vn", "-f", "null", "-",
    ], timeout=60)
    mean_m = re.search(r"mean_volume:\s*(-?[0-9.]+)\s*dB", r.stderr)
    max_m = re.search(r"max_volume:\s*(-?[0-9.]+)\s*dB", r.stderr)
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", r.stderr)]
    silences = [{"start": round(s, 2), "end": round(ends[i], 2) if i < len(ends) else None} for i, s in enumerate(starts)]
    return {
        "mean_volume_db": float(mean_m.group(1)) if mean_m else -20.0,
        "max_volume_db": float(max_m.group(1)) if max_m else -1.0,
        "silence_segments": silences[:25],
    }

def detect_music_beats(audio_path: str, max_sec: float = 90.0) -> dict[str, Any]:
    """Fast NumPy onset-energy beat detector (< 1s on Termux)."""
    sr = 11025
    proc = subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error",
        "-i", audio_path, "-t", str(max_sec), "-vn", "-ac", "1", "-ar", str(sr),
        "-f", "f32le", "pipe:1",
    ], capture_output=True, timeout=30, check=False)
    if proc.returncode != 0 or len(proc.stdout) < 4096:
        return {"bpm": 120.0, "beats": []}
    samples = np.frombuffer(proc.stdout, dtype=np.float32)
    hop = 512
    n_frames = len(samples) // hop
    if n_frames < 10:
        return {"bpm": 120.0, "beats": []}
    frames = samples[: n_frames * hop].reshape(n_frames, hop)
    energy = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-9)
    flux = np.maximum(0.0, np.diff(energy, prepend=energy[0]))
    thresh = float(np.mean(flux) + 1.35 * np.std(flux))
    min_gap = int(0.32 * sr / hop)
    peaks = []
    last = -min_gap
    for i in range(1, len(flux) - 1):
        if flux[i] > thresh and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1] and (i - last) >= min_gap:
            peaks.append(round(i * hop / sr, 2))
            last = i
    bpm = 120.0
    if len(peaks) >= 4:
        diffs = [peaks[i + 1] - peaks[i] for i in range(len(peaks) - 1) if 0.28 <= (peaks[i + 1] - peaks[i]) <= 1.2]
        if diffs:
            bpm = round(60.0 / float(np.median(diffs)), 1)
    return {"bpm": bpm, "beats": peaks[:120]}

def extract_keyframes(file_path: str, tag: str, count: int = 5) -> list[str]:
    meta = probe_media(file_path)
    dur = meta.get("duration", 0.0)
    if dur <= 0.1 or not meta.get("has_video"):
        return []
    out_dir = STORAGE_DIR / "keyframes" / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    step = max(0.3, dur / (count + 1))
    paths = []
    for i in range(1, count + 1):
        ts = min(dur - 0.1, step * i)
        out_f = out_dir / f"kf_{i:02d}.jpg"
        run_cmd(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.3f}", "-i", file_path,
                 "-frames:v", "1", "-vf", "scale=384:-1", "-q:v", "6", str(out_f)], 20)
        if out_f.exists():
            paths.append(str(out_f))
    return paths

def full_reference_analysis(file_path: str, tag: str) -> dict[str, Any]:
    meta = probe_media(file_path)
    dur = max(0.1, meta.get("duration", 0.1))
    cuts = detect_scenes(file_path)
    bounds = [0.0] + [c for c in cuts if 0.1 < c < dur - 0.1] + [dur]
    durs = [round(bounds[i + 1] - bounds[i], 3) for i in range(len(bounds) - 1)] or [round(dur, 3)]
    beats_info = detect_music_beats(file_path) if meta.get("has_audio") else {"bpm": 120.0, "beats": []}
    return {
        "metadata": meta,
        "pacing_measured": {
            "total_cuts": len(cuts),
            "cuts_per_minute": round((len(cuts) / dur) * 60.0, 2),
            "cut_timestamps": cuts[:60],
            "avg_clip_duration_sec": round(statistics.mean(durs), 2),
            "median_clip_duration_sec": round(statistics.median(durs), 2),
            "hook_duration_sec": round(min(3.5, durs[0]), 2),
            "estimated_bpm": beats_info["bpm"],
        },
        "color_measured": analyze_color_stats(file_path) if meta.get("has_video") else {},
        "audio_measured": analyze_audio_stats(file_path) if meta.get("has_audio") else {},
        "keyframes": extract_keyframes(file_path, tag, count=5),
    }
