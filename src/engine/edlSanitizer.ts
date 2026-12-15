import { z } from "zod";
import type { BRollSlot, TimelineSegment, WordToken } from "@/types/studio";

const segSchema = z.object({
  id: z.string().optional(),
  start: z.coerce.number().finite(),
  end: z.coerce.number().finite(),
  status: z.enum(["cut", "kept"]).default("kept"),
  aiDiffType: z.string().optional(),
  aiLabel: z.string().optional(),
  zoomScale: z.coerce.number().finite().optional(),
  zoomType: z.string().optional(),
});

const wordSchema = z.object({
  id: z.string().optional(),
  segmentId: z.string().optional(),
  text: z.string().min(1),
  normalizedText: z.string().optional(),
  start: z.coerce.number().finite(),
  end: z.coerce.number().finite(),
  confidence: z.coerce.number().finite().optional(),
  highlight: z.boolean().optional(),
});

const brollSchema = z.object({
  id: z.string().optional(),
  start: z.coerce.number().finite(),
  end: z.coerce.number().finite(),
  cueTitle: z.string().optional(),
  cueDescription: z.string().optional(),
  fitMode: z.string().optional(),
  visualJob: z.string().optional(),
});

export function sanitizeEdlOutput(
  raw: Record<string, unknown>,
  duration: number,
  fallbackSegments: TimelineSegment[]
) {
  const safeDur = Math.max(0.5, Number(duration) || 15);
  const parsedSegs = z.array(segSchema).safeParse(raw?.segments);
  let segments: TimelineSegment[] = [];

  if (parsedSegs.success && parsedSegs.data.length > 0) {
    const sorted = [...parsedSegs.data].sort((a, b) => a.start - b.start);
    let cursor = 0;
    let prevZoom = false;
    for (let i = 0; i < sorted.length; i++) {
      const s = sorted[i];
      const start = Math.max(cursor, Math.min(safeDur - 0.05, Number(s.start.toFixed(2))));
      const end = Math.max(start + 0.05, Math.min(safeDur, Number(s.end.toFixed(2))));
      if (start > cursor + 0.05) {
        segments.push({
          id: `seg-gap-${i}`, start: Number(cursor.toFixed(2)), end: start,
          status: "kept", originalStatus: "kept", zoomScale: 1.0,
        });
      }
      let zScale = typeof s.zoomScale === "number" ? Math.min(1.2, Math.max(1.0, s.zoomScale)) : 1.0;
      if (zScale > 1.02 && prevZoom) zScale = 1.0;
      prevZoom = s.status === "kept" && zScale > 1.02;
      segments.push({
        id: s.id || `seg-${segments.length + 1}`,
        start, end, status: s.status, originalStatus: s.status,
        aiDiffType: s.aiDiffType as TimelineSegment["aiDiffType"],
        aiLabel: s.aiLabel, zoomScale: zScale,
        zoomType: (zScale > 1.02 ? (s.zoomType || "punch") : "none") as TimelineSegment["zoomType"],
      });
      cursor = end;
    }
    if (cursor < safeDur - 0.08) {
      segments.push({
        id: `seg-tail`, start: Number(cursor.toFixed(2)), end: Number(safeDur.toFixed(2)),
        status: "kept", originalStatus: "kept", zoomScale: 1.0,
      });
    }
  } else {
    segments = fallbackSegments;
  }

  const parsedWords = z.array(wordSchema).safeParse(raw?.words);
  const words: WordToken[] = (parsedWords.success ? parsedWords.data : [])
    .map((w, idx) => {
      const start = Math.max(0, Math.min(safeDur - 0.05, Number(w.start.toFixed(2))));
      const end = Math.max(start + 0.05, Math.min(safeDur, Number(w.end.toFixed(2))));
      return {
        id: w.id || `w-${idx + 1}`,
        segmentId: w.segmentId || segments[0]?.id || "seg-1",
        text: w.text.trim(),
        normalizedText: (w.normalizedText || w.text).trim(),
        start, end,
        confidence: w.confidence ?? 0.94,
        highlight: Boolean(w.highlight),
      };
    })
    .sort((a, b) => a.start - b.start);

  const parsedBroll = z.array(brollSchema).safeParse(raw?.brollSlots);
  const brollSlots: BRollSlot[] = (parsedBroll.success ? parsedBroll.data : [])
    .filter((b) => b.start >= 3.0 && b.end > b.start + 0.5 && b.start < safeDur)
    .map((b, idx) => ({
      id: b.id || `br-${idx + 1}`,
      start: Number(b.start.toFixed(2)),
      end: Number(Math.min(safeDur, b.end).toFixed(2)),
      cueTitle: b.cueTitle || "B-Roll Proof",
      cueDescription: b.cueDescription || "Drop supporting image or clip",
      fitMode: (b.fitMode as BRollSlot["fitMode"]) || "dual-blur",
      kenBurns: true, mediaUrl: null, mediaType: "none",
      visualJob: (b.visualJob as BRollSlot["visualJob"]) || "PROVE",
    }));

  return { segments, words, brollSlots };
}
