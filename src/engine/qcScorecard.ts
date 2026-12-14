import type {
  AudioSettings,
  BRollSlot,
  CaptionSettings,
  QCScorecard,
  SafeZoneMode,
  StylePresetId,
  TimelineSegment,
  WordToken,
} from "@/types/studio";
import { getKeptDuration, getKeptSegments } from "@/engine/zoomMath";

export interface QCInput {
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
  presetId: StylePresetId;
  captions: CaptionSettings;
  safeZone: SafeZoneMode;
  audio: AudioSettings;
}

export function computeQCScorecard(input: QCInput): QCScorecard {
  const kept = getKeptSegments(input.segments);
  const keptDur = Math.max(0.1, getKeptDuration(input.segments));
  const mins = Math.max(0.15, keptDur / 60);
  const alerts: string[] = [];

  if (kept.length === 0) alerts.push("Hard Reject: No kept segments remaining on timeline.");

  let zoomCount = 0;
  let consecutiveZooms = 0;
  for (let i = 0; i < kept.length; i++) {
    const z = (kept[i].zoomScale ?? 1) > 1.02;
    if (z) zoomCount++;
    if (z && i > 0 && (kept[i - 1].zoomScale ?? 1) > 1.02) consecutiveZooms++;
  }
  if (consecutiveZooms > 0) alerts.push("Stacked punch-ins detected: alternate 100% -> 114% -> 100%.");

  const captionComplexity = !input.captions.enabled ? 0.1 : input.presetId === "hormozi-punch" ? 0.75 : 0.4;
  const zoomDensity = Math.min(1, zoomCount / (mins * 12));
  const overlayDensity = Math.min(1, input.brollSlots.filter((b) => b.mediaUrl).length / (mins * 6));
  const sfxDensity = input.presetId === "hormozi-punch" ? 0.5 : 0.2;
  const transitionDensity = Math.min(1, kept.length / (mins * 25));

  const visualLoadScore = Number(
    (
      captionComplexity * 0.3 +
      sfxDensity * 0.2 +
      transitionDensity * 0.2 +
      zoomDensity * 0.15 +
      overlayDensity * 0.15
    ).toFixed(2)
  );
  const overEdited = visualLoadScore > 0.75;
  if (overEdited) alerts.push(`Over-Editing Guard: visual load ${visualLoadScore} > 0.75. Simplify captions/zooms.`);

  const totalChars = input.words.reduce((acc, w) => acc + (w.normalizedText || w.text).length, 0);
  const cps = totalChars / keptDur;
  if (input.captions.enabled && cps > 18) alerts.push(`Caption speed ${cps.toFixed(1)} CPS > 18 CPS limit.`);

  if (input.captions.enabled && input.safeZone !== "off" && input.captions.yPositionPct > 72) {
    alerts.push("Safe-Zone Collision: captions sit too low for Shorts/Reels UI.");
  }

  const speech = kept.length > 0 ? 25 : 0;
  const audio = input.audio.proVoiceChain ? 20 : 14;
  const visual = Math.max(6, 15 - consecutiveZooms * 3);
  const captions = !input.captions.enabled ? 13 : cps <= 18 ? 15 : 10;
  const rhythm = overEdited ? 6 : 10;
  const meaning = kept.length > 0 ? 10 : 0;
  const exportReady = kept.length > 0 ? 5 : 0;

  return {
    total: speech + audio + visual + captions + rhythm + meaning + exportReady,
    visualLoadScore,
    overEdited,
    breakdown: { speech, audio, visual, captions, rhythm, meaning, exportReady },
    alerts,
  };
}
