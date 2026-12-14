import { getSafeZoneBox } from "@/engine/safeZones";
import { pickChunkHighlightIndex } from "@/engine/hinglishNormalizer";
import type { CaptionSettings, SafeZoneMode, StylePresetId, WordToken } from "@/types/studio";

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
  if (settings.hookOnly && time > 3.5) return;

  const activeIdx = words.findIndex((w) => time >= w.start && time <= w.end + 0.08);
  if (activeIdx === -1) return;

  const chunkSize = Math.max(2, Math.min(6, settings.maxWordsPerChunk || 3));
  const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
  const chunk = words.slice(chunkStart, chunkStart + chunkSize);
  if (chunk.length === 0) return;

  const activeWord = words[activeIdx];
  const elapsed = Math.max(0, time - activeWord.start);
  const popScale =
    presetId === "hormozi-punch" || presetId === "ugc-ad"
      ? elapsed < 0.06
        ? 0.9 + (elapsed / 0.06) * 0.15
        : elapsed < 0.11
        ? 1.05 - ((elapsed - 0.06) / 0.05) * 0.05
        : 1.0
      : 1.0;

  const box = getSafeZoneBox(safeZone, width, height);
  const fontSize = Math.round((settings.fontSize || 48) * (width / 1080));
  const isUpper = presetId === "hormozi-punch" || presetId === "ugc-ad" || presetId === "news-reaction";
  const fontWeight = presetId === "premium-minimal" ? "600" : "800";

  const labels = chunk.map((w) => {
    const raw = settings.normalizeHinglish ? w.normalizedText || w.text : w.text;
    return isUpper ? raw.toUpperCase() : raw;
  });

  ctx.save();
  ctx.font = `${fontWeight} ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const spaceW = ctx.measureText(" ").width;
  const widths = labels.map((l) => ctx.measureText(l).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, labels.length - 1);
  const clampedScale = totalW > box.safeWidth ? box.safeWidth / totalW : 1;

  const rawY = height * (settings.yPositionPct / 100);
  const clampedY = Math.max(box.top + fontSize, Math.min(box.bottom - fontSize, rawY));

  ctx.translate(box.safeCenterX, clampedY);
  ctx.scale(clampedScale * popScale, clampedScale * popScale);

  if (presetId === "educator-tutorial" || presetId === "news-reaction") {
    const padX = fontSize * 0.45;
    const padY = fontSize * 0.35;
    ctx.fillStyle = "rgba(10, 10, 10, 0.78)";
    ctx.beginPath();
    ctx.roundRect(-totalW / 2 - padX, -fontSize / 2 - padY, totalW + padX * 2, fontSize + padY * 2, 12);
    ctx.fill();
  }

  const hlIdx = chunk.findIndex((w) => w.highlight);
  const powerIdx = hlIdx >= 0 ? hlIdx : pickChunkHighlightIndex(chunk);
  let cursorX = -totalW / 2;

  chunk.forEach((w, idx) => {
    const isCurrent = w.id === activeWord.id;
    const isPower = idx === powerIdx;
    let fill = "#FFFFFF";
    if (presetId === "hormozi-punch") {
      fill = isCurrent ? "#FCC934" : isPower ? "#22C55E" : "#FFFFFF";
    } else if (presetId === "ugc-ad" || presetId === "news-reaction") {
      fill = isCurrent || isPower ? "#FCC934" : "#FFFFFF";
    } else if (presetId === "premium-minimal") {
      fill = isCurrent ? "#FFFFFF" : "rgba(255,255,255,0.75)";
    } else if (presetId === "clean-storytelling") {
      fill = isCurrent ? "#F5F5F5" : "rgba(245,245,245,0.8)";
    }

    if (presetId === "premium-minimal" || presetId === "clean-storytelling") {
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
    } else {
      ctx.lineWidth = Math.max(4, fontSize * 0.14);
      ctx.strokeStyle = "#000000";
      ctx.lineJoin = "round";
      ctx.strokeText(labels[idx], cursorX, 0);
    }

    ctx.fillStyle = fill;
    ctx.fillText(labels[idx], cursorX, 0);
    cursorX += widths[idx] + spaceW;
  });

  ctx.restore();
}
