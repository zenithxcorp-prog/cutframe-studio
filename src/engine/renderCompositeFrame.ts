import type {
  BRollSlot, CaptionSettings, SafeZoneMode,
  StylePresetId, TimelineSegment, WordToken,
} from "@/types/studio";
import { computeEyeLineZoomTransform, easeOutCubic, getActiveSegment } from "@/engine/zoomMath";
import { drawSyntheticTalkingHead } from "@/engine/syntheticTalkingHead";
import { drawCaptions } from "@/engine/captionRenderer";
import { drawSafeZoneOverlay } from "@/engine/safeZoneOverlay";
import { drawBRollSlot, drawCover, type MediaDrawable } from "@/engine/brollRenderer";

export interface CompositeRenderInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  videoEl: HTMLVideoElement | null;
  brollMediaMap: Map<string, MediaDrawable>;
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
  presetId: StylePresetId;
  captions: CaptionSettings;
  safeZone: SafeZoneMode;
  showSafeZoneOverlay: boolean;
  splitWipePct?: number | null;
}

function drawBaseAroll(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  time: number, videoEl: HTMLVideoElement | null, isSpeaking: boolean, isRaw: boolean
): void {
  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    drawCover(ctx, videoEl, 0, 0, width, height, 1);
  } else {
    drawSyntheticTalkingHead(ctx, width, height, time, isSpeaking, isRaw);
  }
}

function renderPass(input: CompositeRenderInput, isRaw: boolean): void {
  const { ctx, width, height, time, videoEl, brollMediaMap, segments, words, brollSlots, presetId, captions, safeZone } = input;
  const activeSeg = getActiveSegment(segments, time);
  const isSpeaking = words.some((w) => time >= w.start && time <= w.end);

  ctx.save();
  if (!isRaw && activeSeg && activeSeg.zoomScale && activeSeg.zoomScale > 1.01) {
    const presetMult = presetId === "clean-storytelling" ? 0.6 : 1.0;
    const segDur = Math.max(0.25, activeSeg.end - activeSeg.start);
    const progress = Math.max(0, Math.min(1, (time - activeSeg.start) / segDur));
    const animFactor = activeSeg.zoomType === "smooth" ? easeOutCubic(progress) : 1.0;
    const effectiveScale = 1 + (activeSeg.zoomScale - 1) * presetMult * animFactor;

    const { scale, offsetY } = computeEyeLineZoomTransform(effectiveScale, width, height);
    const anchorX = typeof activeSeg.eyeX === "number" ? (0.5 - activeSeg.eyeX) * width * (scale - 1) : 0;
    ctx.translate(width / 2 + anchorX, height / 2 + offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
  }
  drawBaseAroll(ctx, width, height, time, videoEl, isSpeaking, isRaw);
  ctx.restore();

  if (!isRaw) {
    const activeBRoll = brollSlots.find((b) => time >= b.start && time <= b.end && b.mediaUrl);
    if (activeBRoll) {
      drawBRollSlot(ctx, width, height, time, activeBRoll, brollMediaMap.get(activeBRoll.id));
    }
    drawCaptions(ctx, width, height, time, words, presetId, captions, safeZone);
  }
}

export function renderCompositeFrame(input: CompositeRenderInput): void {
  const { ctx, width, height, showSafeZoneOverlay, safeZone, splitWipePct } = input;
  ctx.clearRect(0, 0, width, height);

  if (typeof splitWipePct === "number") {
    const wipeX = Math.round((splitWipePct / 100) * width);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, wipeX, height); ctx.clip();
    renderPass(input, true); ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.rect(wipeX, 0, width - wipeX, height); ctx.clip();
    renderPass(input, false); ctx.restore();

    ctx.fillStyle = "#F5F5F5";
    ctx.fillRect(wipeX - 2, 0, 4, height);
  } else {
    renderPass(input, false);
  }

  if (showSafeZoneOverlay) drawSafeZoneOverlay(ctx, width, height, safeZone);
}
