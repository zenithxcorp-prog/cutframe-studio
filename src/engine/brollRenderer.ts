import type { BRollSlot } from "@/types/studio";

export type MediaDrawable = HTMLImageElement | HTMLVideoElement;

function getSourceDims(el: MediaDrawable): { sw: number; sh: number } {
  if (el instanceof HTMLVideoElement) {
    return { sw: el.videoWidth || 1280, sh: el.videoHeight || 720 };
  }
  return { sw: el.naturalWidth || 1280, sh: el.naturalHeight || 720 };
}

export function drawCover(
  ctx: CanvasRenderingContext2D,
  el: MediaDrawable,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  extraScale = 1
): void {
  const { sw, sh } = getSourceDims(el);
  if (!sw || !sh) return;
  const baseScale = Math.max(dw / sw, dh / sh) * extraScale;
  const rw = sw * baseScale;
  const rh = sh * baseScale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(el, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
  ctx.restore();
}

export function drawBRollSlot(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  slot: BRollSlot,
  media: MediaDrawable | undefined
): void {
  if (!media) return;
  const duration = Math.max(0.1, slot.end - slot.start);
  const progress = Math.max(0, Math.min(1, (time - slot.start) / duration));
  const kbScale = slot.kenBurns && slot.mediaType === "image" ? 1 + progress * 0.08 : 1;

  if (slot.fitMode === "smart-fill") {
    drawCover(ctx, media, 0, 0, width, height, kbScale);
    return;
  }

  if (slot.fitMode === "split-50-50") {
    const topH = Math.round(height * 0.5);
    drawCover(ctx, media, 0, 0, width, topH, kbScale);
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, topH - 2, width, 4);
    return;
  }

  // Dual-Blur Frame (Zero black bars: blurred cover backdrop + sharp centered foreground)
  ctx.save();
  ctx.filter = "blur(26px) brightness(0.55)";
  drawCover(ctx, media, 0, 0, width, height, 1.12);
  ctx.restore();

  const { sw, sh } = getSourceDims(media);
  const padW = width * 0.92;
  const padH = height * 0.62;
  const fitScale = Math.min(padW / sw, padH / sh) * kbScale;
  const rw = sw * fitScale;
  const rh = sh * fitScale;
  const rx = (width - rw) / 2;
  const ry = (height - rh) / 2 - height * 0.04;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 16);
  ctx.clip();
  ctx.drawImage(media, rx, ry, rw, rh);
  ctx.restore();
}
