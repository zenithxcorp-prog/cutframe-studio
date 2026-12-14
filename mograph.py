import math
import random
import subprocess
from pathlib import Path
from typing import Any
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from db import STORAGE_DIR

FONT_DIR = STORAGE_DIR / "fonts"
FONT_BOLD = [
    str(FONT_DIR / "Montserrat-ExtraBold.ttf"),
    str(FONT_DIR / "Montserrat-Bold.ttf"),
    "/system/fonts/Roboto-Bold.ttf",
    "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
]
FONT_DISPLAY = [
    str(FONT_DIR / "BebasNeue-Regular.ttf"),
    str(FONT_DIR / "Montserrat-ExtraBold.ttf"),
    "/system/fonts/Roboto-Bold.ttf",
]

THEMES = {
    "crimson": {"bg": (11, 3, 5), "glow": (220, 38, 38), "accent": (248, 113, 113), "card": (30, 8, 12), "rim": (255, 160, 160), "text": (255, 255, 255)},
    "amber":   {"bg": (14, 9, 3), "glow": (245, 158, 11), "accent": (253, 224, 71), "card": (36, 22, 8), "rim": (254, 240, 138), "text": (255, 255, 255)},
    "cyan":    {"bg": (4, 11, 16), "glow": (6, 182, 212), "accent": (103, 232, 249), "card": (10, 26, 36), "rim": (165, 243, 252), "text": (255, 255, 255)},
    "emerald": {"bg": (4, 14, 10), "glow": (16, 185, 129), "accent": (110, 231, 183), "card": (10, 32, 22), "rim": (167, 243, 208), "text": (255, 255, 255)},
}

_FONT_CACHE: dict[tuple[str, int], Any] = {}

def _font(size: int, display: bool = False):
    key = ("d" if display else "b", size)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    for fp in (FONT_DISPLAY if display else FONT_BOLD):
        if Path(fp).exists():
            try:
                f = ImageFont.truetype(fp, size)
                _FONT_CACHE[key] = f
                return f
            except Exception:
                pass
    f = ImageFont.load_default()
    _FONT_CACHE[key] = f
    return f

def _ease_out(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3

def _wrap(draw: ImageDraw.ImageDraw, text: str, font, max_w: int) -> list[str]:
    words, lines, cur = str(text).split(), [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textbbox((0, 0), cand, font=font)[2] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or [str(text)]

def _text_shadow(draw: ImageDraw.ImageDraw, xy: tuple[int, int], text: str, font, fill: tuple, offset: int = 3):
    x, y = xy
    draw.text((x + offset, y + offset), text, font=font, fill=(0, 0, 0, 180))
    draw.text((x, y), text, font=font, fill=fill)

def _build_cached_bg(w: int, h: int, theme: dict) -> Image.Image:
    """Renders blurred radial glow + subtle pro studio grid ONCE (15x faster!)."""
    sw, sh = max(64, w // 4), max(64, h // 4)
    small = Image.new("RGBA", (sw, sh), theme["bg"] + (255,))
    gd = ImageDraw.Draw(small)
    r = int(min(sw, sh) * 0.56)
    gd.ellipse((sw // 2 - r, sh // 2 - r, sw // 2 + r, sh // 2 + r), fill=theme["glow"] + (105,))
    small = small.filter(ImageFilter.GaussianBlur(radius=max(10, sw // 10)))
    bg = small.resize((w, h), Image.Resampling.BILINEAR)
    # Subtle studio grid lines
    d = ImageDraw.Draw(bg)
    step = max(36, w // 12)
    gc = theme["accent"] + (22,)
    for x in range(0, w, step):
        d.line([(x, 0), (x, h)], fill=gc, width=1)
    for y in range(0, h, step):
        d.line([(0, y), (w, y)], fill=gc, width=1)
    return bg

def _draw_glass_card(img: Image.Image, box: tuple[int, int, int, int], theme: dict, radius: int = 20, alpha: int = 235):
    """Fast glassmorphic neon card without full-frame blur."""
    x0, y0, x1, y1 = box
    d = ImageDraw.Draw(img)
    # Soft outer halo using 3 stepped translucent strokes (zero GaussianBlur cost!)
    for pad, a in ((10, int(alpha * 0.12)), (6, int(alpha * 0.24)), (3, int(alpha * 0.40))):
        d.rounded_rectangle((x0 - pad, y0 - pad, x1 + pad, y1 + pad), radius=radius + pad // 2, outline=theme["glow"] + (a,), width=4)
    d.rounded_rectangle(box, radius=radius, fill=theme["card"] + (alpha,), outline=theme["accent"] + (min(255, alpha),), width=2)
    # Subtle top rim highlight for glass depth
    d.line([(x0 + radius, y0 + 2), (x1 - radius, y0 + 2)], fill=theme["rim"] + (min(220, alpha),), width=2)

def _draw_icon(draw: ImageDraw.ImageDraw, kind: str, cx: int, cy: int, s: int, col: tuple):
    k = (kind or "star").lower()
    if k in ("lamp", "light", "bulb"):
        draw.polygon([(cx - s // 2, cy), (cx + s // 2, cy), (cx + s // 3, cy - s // 2), (cx - s // 3, cy - s // 2)], outline=col, width=4)
        draw.line([(cx, cy), (cx, cy + s // 2)], fill=col, width=4)
        draw.line([(cx - s // 3, cy + s // 2), (cx + s // 3, cy + s // 2)], fill=col, width=4)
    elif k in ("curtains", "window", "dark"):
        draw.rectangle((cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2), outline=col, width=4)
        draw.line([(cx, cy - s // 2), (cx, cy + s // 2)], fill=col, width=3)
        draw.line([(cx - s // 2, cy), (cx + s // 2, cy)], fill=col, width=3)
    elif k in ("phone", "mobile", "screen"):
        draw.rounded_rectangle((cx - s // 3, cy - s // 2, cx + s // 3, cy + s // 2), radius=8, outline=col, width=4)
        draw.ellipse((cx - 4, cy + s // 3 - 4, cx + 4, cy + s // 3 + 4), fill=col)
    elif k in ("moon", "sleep", "night"):
        draw.arc((cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2), 40, 310, fill=col, width=5)
    elif k in ("check", "win", "bolt"):
        draw.line([(cx - s // 2, cy), (cx - s // 8, cy + s // 3), (cx + s // 2, cy - s // 3)], fill=col, width=5)
    else:
        draw.ellipse((cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2), outline=col, width=4)
        draw.ellipse((cx - s // 5, cy - s // 5, cx + s // 5, cy + s // 5), fill=col)

def _render_frame(spec: dict[str, Any], w: int, h: int, t: float, dur: float, seeds: list, cached_bg: Image.Image | None) -> Image.Image:
    tpl = spec.get("template", "glow_title_box")
    theme = THEMES.get(spec.get("theme", "crimson"), THEMES["crimson"])
    title = str(spec.get("title") or "").upper()
    subtitle = str(spec.get("subtitle") or "")
    transparent = tpl in ("floating_callout", "lower_third")

    if transparent:
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    else:
        img = cached_bg.copy()
        pd = ImageDraw.Draw(img)
        for px, py, rad, spd in seeds:
            ny = (py - t * spd) % h
            nx = (px + math.sin(t * 1.4 + py * 0.02) * 12) % w
            pd.ellipse((nx - rad, ny - rad, nx + rad, ny + rad), fill=theme["accent"] + (100,))

    d = ImageDraw.Draw(img)
    f_xl = _font(max(44, int(w * 0.115)), display=True)
    f_big = _font(max(30, int(w * 0.068)))
    f_med = _font(max(22, int(w * 0.044)))
    f_sm = _font(max(18, int(w * 0.034)))

    if tpl == "kinetic_hook":
        words = (title or "WATCH THIS").split()[:6]
        per = max(0.25, (dur * 0.72) / max(1, len(words)))
        shown = min(len(words), int(t / per) + 1)
        block_h = shown * int(w * 0.13)
        start_y = (h - block_h) // 2
        for idx in range(shown):
            word = words[idx]
            wp = _ease_out((t - idx * per) / 0.18)
            y_off = int((1.0 - wp) * 28)
            col = theme["accent"] if idx == shown - 1 else theme["text"]
            tb = d.textbbox((0, 0), word, font=f_xl)
            x = (w - (tb[2] - tb[0])) // 2
            _text_shadow(d, (x, start_y + idx * int(w * 0.13) + y_off), word, f_xl, col + (int(255 * wp),), 5)

    elif tpl == "glow_title_box":
        p = _ease_out(t / 0.35)
        bw, bh = int(w * 0.84 * (0.90 + 0.10 * p)), int(h * 0.18)
        x0, y0 = (w - bw) // 2, (h - bh) // 2 - int(h * 0.03)
        _draw_glass_card(img, (x0, y0, x0 + bw, y0 + bh), theme, radius=22, alpha=int(235 * p))
        d = ImageDraw.Draw(img)
        vis = title[:max(1, int(len(title) * min(1.0, t / 0.55)))] if title else "HIGHLIGHT"
        tb = d.textbbox((0, 0), vis, font=f_big)
        _text_shadow(d, ((w - (tb[2] - tb[0])) // 2, y0 + (bh - (tb[3] - tb[1])) // 2 - 4), vis, f_big, theme["text"])
        if subtitle and t > 0.35:
            sb = d.textbbox((0, 0), subtitle, font=f_med)
            _text_shadow(d, ((w - (sb[2] - sb[0])) // 2, y0 + bh + 26), subtitle, f_med, theme["accent"])

    elif tpl == "bar_chart_card":
        p = _ease_out(t / 0.35)
        pad = int(w * 0.08)
        box = (pad, int(h * 0.22), w - pad, int(h * 0.73))
        _draw_glass_card(img, box, theme, radius=24, alpha=int(235 * p))
        d = ImageDraw.Draw(img)
        vals = spec.get("values") or [0.35, 0.58, 0.90, 0.45]
        n = max(1, min(7, len(vals)))
        chart_w = (box[2] - box[0]) - 68
        bar_w = max(20, int(chart_w / (n * 1.6)))
        gap = max(10, int((chart_w - n * bar_w) / max(1, n - 1))) if n > 1 else 0
        base_y = box[3] - 96
        max_bh = int((box[3] - box[1]) * 0.52)
        for i, val in enumerate(vals[:n]):
            bp = _ease_out((t - 0.12 - i * 0.08) / 0.48)
            bh = int(max_bh * max(0.1, min(1.0, float(val))) * bp)
            bx = box[0] + 34 + i * (bar_w + gap)
            col = theme["glow"] if i < n - 1 else theme["accent"]
            d.rounded_rectangle((bx, base_y - bh, bx + bar_w, base_y), radius=8, fill=col)
            if bp > 0.6:
                pct_txt = f"{int(float(val)*100)}%"
                pb = d.textbbox((0, 0), pct_txt, font=f_sm)
                d.text((bx + (bar_w - (pb[2] - pb[0])) // 2, base_y - bh - 26), pct_txt, font=f_sm, fill=theme["text"])
        vis = (title or subtitle or "GROWTH")[:max(1, int(len(title or subtitle or "GROWTH") * min(1.0, t / 0.7)))]
        lines = _wrap(d, vis, f_med, box[2] - box[0] - 40)
        ty = box[3] - 72
        for ln in lines[:2]:
            lb = d.textbbox((0, 0), ln, font=f_med)
            _text_shadow(d, ((w - (lb[2] - lb[0])) // 2, ty), ln, f_med, theme["text"])
            ty += int(w * 0.05)

    elif tpl == "icon_cards_grid":
        bh = int(h * 0.105)
        b_box = (int(w * 0.08), int(h * 0.13), int(w * 0.92), int(h * 0.13) + bh)
        _draw_glass_card(img, b_box, theme, radius=18, alpha=240)
        d = ImageDraw.Draw(img)
        if title:
            tb = d.textbbox((0, 0), title, font=f_big)
            _text_shadow(d, ((w - (tb[2] - tb[0])) // 2, b_box[1] + (bh - (tb[3] - tb[1])) // 2 - 4), title, f_big, theme["text"])
        cards = (spec.get("cards") or [{"icon": "win", "label": "STEP 1"}, {"icon": "lamp", "label": "STEP 2"}, {"icon": "curtains", "label": "STEP 3"}])[:3]
        vertical = h > w
        for idx, c in enumerate(cards):
            appear_t = float(c.get("appear_offset_sec", idx * (dur / max(3.2, len(cards) + 0.6))))
            if t < appear_t:
                continue
            cp = _ease_out((t - appear_t) / 0.30)
            if vertical:
                cw, ch = int(w * 0.82), int(h * 0.155)
                cx0, cy0 = (w - cw) // 2, int(h * 0.30) + idx * (ch + 24) - int((1.0 - cp) * 28)
            else:
                cw, ch = int(w * 0.26), int(h * 0.42)
                cx0 = int(w * 0.08) + idx * (cw + int(w * 0.03))
                cy0 = int(h * 0.36) - int((1.0 - cp) * 32)
            _draw_glass_card(img, (cx0, cy0, cx0 + cw, cy0 + ch), theme, radius=18, alpha=int(235 * cp))
            d = ImageDraw.Draw(img)
            ic_s = min(cw, ch) // 3
            if vertical:
                _draw_icon(d, c.get("icon", "star"), cx0 + 60, cy0 + ch // 2, ic_s, theme["accent"])
                _text_shadow(d, (cx0 + 120, cy0 + ch // 2 - 16), str(c.get("label", "")), f_med, theme["text"])
            else:
                _draw_icon(d, c.get("icon", "star"), cx0 + cw // 2, cy0 + int(ch * 0.35), ic_s, theme["accent"])
                lines = _wrap(d, str(c.get("label", "")), f_sm, cw - 24)
                ly = cy0 + int(ch * 0.64)
                for ln in lines[:2]:
                    lb = d.textbbox((0, 0), ln, font=f_sm)
                    _text_shadow(d, (cx0 + (cw - (lb[2] - lb[0])) // 2, ly), ln, f_sm, theme["text"])
                    ly += int(w * 0.038)

    elif tpl == "floating_callout":
        p = _ease_out(t / 0.28)
        bw, bh = int(w * 0.80), int(h * 0.115)
        x0, y0 = (w - bw) // 2, int(h * 0.09) - int((1.0 - p) * 22)
        _draw_glass_card(img, (x0, y0, x0 + bw, y0 + bh), theme, radius=16, alpha=int(225 * p))
        d = ImageDraw.Draw(img)
        lines = _wrap(d, title or subtitle, f_med, bw - 34)
        ty = y0 + (bh - len(lines[:2]) * int(w * 0.05)) // 2 - 4
        for ln in lines[:2]:
            lb = d.textbbox((0, 0), ln, font=f_med)
            _text_shadow(d, (x0 + (bw - (lb[2] - lb[0])) // 2, ty), ln, f_med, theme["text"])
            ty += int(w * 0.05)
        for seg in range(3):
            yy = y0 + bh + 10 + seg * 15
            d.line([(w // 2, yy), (w // 2, yy + 8)], fill=theme["accent"] + (int(220 * p),), width=4)

    elif tpl == "lower_third":
        p = _ease_out(t / 0.32)
        bw, bh = int(w * 0.72), int(h * 0.095)
        x0 = int(w * 0.06) - int((1.0 - p) * 80)
        y0 = int(h * 0.76)
        _draw_glass_card(img, (x0, y0, x0 + bw, y0 + bh), theme, radius=14, alpha=int(230 * p))
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((x0 + 8, y0 + 10, x0 + 14, y0 + bh - 10), radius=3, fill=theme["accent"] + (int(255 * p),))
        _text_shadow(d, (x0 + 28, y0 + 14), title or "PRO TIP", f_med, theme["text"])
        if subtitle:
            d.text((x0 + 28, y0 + 14 + int(w * 0.052)), subtitle[:38], font=f_sm, fill=theme["accent"])

    # Warm film-burn flash sweep on first 0.20s
    if not transparent and spec.get("flash_entry", True) and t < 0.20:
        fa = int((1.0 - t / 0.20) * 175)
        flash = Image.new("RGBA", (w, h), (255, 195, 110, fa))
        img = Image.alpha_composite(img, flash)

    return img

def render_mograph_clip(spec: dict[str, Any], w: int, h: int, fps: int, tag: str) -> Path | None:
    dur = max(0.8, min(12.0, float(spec.get("end_sec", 3.0)) - float(spec.get("start_sec", 0.0))))
    mg_fps = max(15, min(20, int(fps)))  # 20fps for graphics = 35% faster render, silky smooth
    total_frames = max(14, int(round(dur * mg_fps)))
    tpl = spec.get("template", "glow_title_box")
    transparent = tpl in ("floating_callout", "lower_third")
    out_path = STORAGE_DIR / "mograph" / f"mg_{tag}.{'mov' if transparent else 'mp4'}"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    theme = THEMES.get(spec.get("theme", "crimson"), THEMES["crimson"])
    cached_bg = None if transparent else _build_cached_bg(w, h, theme)
    rng = random.Random(hash(tag) & 0xFFFFFFFF)
    seeds = [(rng.uniform(0, w), rng.uniform(0, h), rng.uniform(2, 4.5), rng.uniform(18, 50)) for _ in range(22)]

    if transparent:
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-threads", "0",
            "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-r", str(mg_fps), "-i", "-",
            "-c:v", "png", "-compression_level", "1", "-pix_fmt", "rgba", str(out_path),
        ]
    else:
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-threads", "0",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(mg_fps), "-i", "-",
            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", str(out_path),
        ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for i in range(total_frames):
            frame = _render_frame(spec, w, h, i / mg_fps, dur, seeds, cached_bg)
            proc.stdin.write(frame.tobytes() if transparent else frame.convert("RGB").tobytes())
    finally:
        if proc.stdin:
            proc.stdin.close()
        proc.wait()
    return out_path if out_path.exists() and out_path.stat().st_size > 100 else None
