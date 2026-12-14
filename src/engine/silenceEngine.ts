import type { TimelineSegment } from "@/types/studio";

export interface SilenceOptions {
  minSilenceSec?: number;
  prePadSec?: number;
  postPadSec?: number;
  stripOpeningSilence?: boolean;
}

export function analyzeAdaptiveSilence(
  samples: Float32Array,
  sampleRate: number,
  duration: number,
  opts: SilenceOptions = {}
): { segments: TimelineSegment[]; thresholdDb: number; noiseFloorDb: number } {
  const minSilence = opts.minSilenceSec ?? 0.48;
  const prePad = Math.max(0.04, opts.prePadSec ?? 0.05);
  const postPad = Math.max(0.16, opts.postPadSec ?? 0.17);
  const frameSec = 0.02;
  const step = Math.max(1, Math.floor(sampleRate * frameSec));
  const dbFrames: number[] = [];

  for (let i = 0; i < samples.length; i += step) {
    let sum = 0;
    const end = Math.min(samples.length, i + step);
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    const rms = Math.sqrt(sum / Math.max(1, end - i));
    dbFrames.push(rms > 1e-6 ? 20 * Math.log10(rms) : -90);
  }

  const sorted = [...dbFrames].sort((a, b) => a - b);
  const p10 = sorted[Math.floor(sorted.length * 0.1)] ?? -50;
  const thresholdDb = Math.max(-42, Math.min(-24, p10 + 8.0));

  const rawSilences: { start: number; end: number }[] = [];
  let inSil = false;
  let silStart = 0;

  for (let i = 0; i < dbFrames.length; i++) {
    const t = i * frameSec;
    const quiet = dbFrames[i] < thresholdDb;
    if (quiet && !inSil) {
      inSil = true;
      silStart = t;
    } else if (!quiet && inSil) {
      inSil = false;
      if (t - silStart >= minSilence) rawSilences.push({ start: silStart, end: t });
    }
  }
  if (inSil && duration - silStart >= minSilence) {
    rawSilences.push({ start: silStart, end: duration });
  }

  const cuts: { start: number; end: number }[] = [];
  for (const s of rawSilences) {
    const isOpening = s.start < 0.05 && (opts.stripOpeningSilence ?? true);
    const cutStart = isOpening ? 0 : s.start + postPad;
    const cutEnd = Math.min(duration, s.end - prePad);
    if (cutEnd - cutStart >= 0.22) cuts.push({ start: cutStart, end: cutEnd });
  }

  const segments: TimelineSegment[] = [];
  let cursor = 0;
  let keptIdx = 0;

  for (const c of cuts) {
    if (c.start > cursor + 0.05) {
      const zoom = keptIdx % 2 === 1 ? 1.14 : 1.0;
      segments.push({
        id: `seg-${segments.length + 1}`,
        start: Number(cursor.toFixed(2)),
        end: Number(c.start.toFixed(2)),
        status: "kept",
        originalStatus: "kept",
        zoomScale: zoom,
        zoomType: zoom > 1 ? "punch" : "none",
      });
      keptIdx++;
    }
    const durLabel = (c.end - c.start).toFixed(1);
    segments.push({
      id: `seg-${segments.length + 1}`,
      start: Number(c.start.toFixed(2)),
      end: Number(c.end.toFixed(2)),
      status: "cut",
      originalStatus: "cut",
      aiDiffType: "silence",
      aiLabel: `Cut Silence ${durLabel}s`,
      zoomScale: 1.0,
    });
    cursor = c.end;
  }

  if (duration - cursor > 0.08 || segments.length === 0) {
    segments.push({
      id: `seg-${segments.length + 1}`,
      start: Number(cursor.toFixed(2)),
      end: Number(duration.toFixed(2)),
      status: "kept",
      originalStatus: "kept",
      zoomScale: 1.0,
    });
  }

  return { segments, thresholdDb, noiseFloorDb: p10 };
}
