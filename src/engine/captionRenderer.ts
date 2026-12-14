import type {
  CaptionSettings,
  SafeZoneMode,
  StylePresetId,
  WordToken,
} from "@/types/studio";
import { easeOutCubic } from "@/engine/zoomMath";

export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  words: WordToken[],
  presetId: StylePresetId,
  settings: CaptionSettings,
  safeZone: SafeZoneMode
): void {
  if (!settings.enabled || words.length === 0) return;

  const activeIdx = words.findIndex((w) => time >= w.start && time <= w.end + 0.14);
  if (activeIdx === -1) return;

  // Clean Storytelling keeps captions minimal (hook-focused first 4.5s or emphasized lines)
  if (presetId === "clean-storytelling" && time > 4.6 && !words[activeIdx].highlight) {
    return;
  }

  const chunkSize = presetId === "hormozi-punch" ? Math.min(4, Math.max(2, settings.maxWordsPerChunk)) : 5;
  const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
  const chunk = words.slice(chunkStart, Math.min(words.length, chunkStart + chunkSize));
  if (chunk.length === 0) return;

  const scaleRatio = width / 1080;
  const baseFontPx = Math.round(settings.fontSize * scaleRatio);
  const weight = presetId === "hormozi-punch" ? 800 : presetId === "premium-minimal" ? 500 : 600;
  ctx.font = `${weight} ${baseFontPx}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "middle";

  // 110ms pop-in animation for Hormozi 2.0 Punch
  const activeWord = words[activeIdx];
  const elapsedMs = Math.max(0, (time - activeWord.start) * 1000);
  const popScale =
    presetId === "hormozi-punch" ? 0.92 + 0.08 * easeOutCubic(elapsedMs / 110) : 1.0;

  // Safe Center X = 46.7% for YT Shorts / Strict Ads; 50% otherwise
  const isRightConstrained = safeZone === "yt-shorts" || safeZone === "strict-ads";
  const centerX = width * (isRightConstrained ? 0.467 : 0.5);
  const clampedYPct = Math.max(22, Math.min(76, settings.yPositionPct));
  const centerY = height * (clampedYPct / 100);

  // Choose at most ONE highlighted word per chunk
  let highlightId: string | null = null;
  if (presetId === "hormozi-punch") {
    highlightId = activeWord.id;
  } else {
    const flagged = chunk.find((w) => w.highlight);
    highlightId = flagged ? flagged.id : null;
  }

  const labels = chunk.map((w) => {
    const raw = settings.normalizeHinglish ? w.normalizedText : w.text;
    return presetId === "hormozi-punch" ? raw.toUpperCase() : raw;
  });

  const spaceW = ctx.measureText(" ").width * 1.15;
  const widths = labels.map((lbl) => ctx.measureText(lbl).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, labels.length - 1);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(popScale, popScale);

  // Subtle dark pill behind Clean Storytelling only
  if (presetId === "clean-storytelling") {
    const padX = 24 * scaleRatio;
    const padY = 14 * scaleRatio;
    ctx.fillStyle = "rgba(10, 10, 10, 0.72)";
    ctx.beginPath();
    ctx.roundRect(-totalW / 2 - padX, -baseFontPx / 2 - padY, totalW + padX * 2, baseFontPx + padY * 2, 12 * scaleRatio);
    ctx.fill();
  }

  let cursorX = -totalW / 2;
  chunk.forEach((word, i) => {
    const label = labels[i];
    const isHL = word.id === highlightId;
    const isActive = word.id === activeWord.id;

    if (presetId === "hormozi-punch") {
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(6, baseFontPx * 0.14);
      ctx.strokeStyle = "#0A0A0A";
      ctx.strokeText(label, cursorX, 0);
      ctx.fillStyle = isHL ? "#FACC15" : "#F5F5F5";
      ctx.fillText(label, cursorX, 0);
    } else if (presetId === "premium-minimal") {
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 14 * scaleRatio;
      ctx.shadowOffsetY = 3 * scaleRatio;
      ctx.fillStyle = isActive ? "#FFFFFF" : "rgba(245, 245, 245, 0.78)";
      ctx.fillText(label, cursorX, 0);
    } else {
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 8 * scaleRatio;
      ctx.fillStyle = isHL ? "#93C5FD" : "#F5F5F5";
      ctx.fillText(label, cursorX, 0);
    }

    cursorX += widths[i] + spaceW;
  });

  ctx.restore();
}
