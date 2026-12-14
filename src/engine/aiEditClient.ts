import { extractMonoWav12k } from "@/engine/extractAudio";
import { analyzeAdaptiveSilence } from "@/engine/silenceEngine";
import { normalizeWordTokens, pickChunkHighlightIndex } from "@/engine/hinglishNormalizer";
import { ARCHETYPE_PRESETS } from "@/data/archetypePresets";
import type {
  AdaptiveStyleDNA,
  AIProviderMode,
  BRollSlot,
  StylePresetId,
  TimelineSegment,
  WordToken,
} from "@/types/studio";

export interface LocalAudioScanResult {
  wavBase64: string;
  wavBytes: number;
  segments: TimelineSegment[];
  thresholdDb: number;
}

export async function scanLocalVideoAudio(objectUrl: string, duration: number, presetId: StylePresetId): Promise<LocalAudioScanResult> {
  const extracted = await extractMonoWav12k(objectUrl);
  const preset = ARCHETYPE_PRESETS[presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
  const minSil = preset.aslRangeSec[0] >= 4.0 ? 0.65 : 0.48;
  const { segments, thresholdDb } = analyzeAdaptiveSilence(extracted.samples, extracted.sampleRate, duration, {
    minSilenceSec: minSil,
    stripOpeningSilence: true,
  });
  return {
    wavBase64: extracted.wavBase64,
    wavBytes: extracted.wavBytes,
    segments,
    thresholdDb,
  };
}

export async function requestAIEdit(params: {
  provider: AIProviderMode;
  geminiKey?: string;
  localEndpoint?: string;
  wavBase64?: string;
  duration: number;
  presetId: StylePresetId;
  segments: TimelineSegment[];
  styleDNA?: AdaptiveStyleDNA;
  editCommand?: string;
}): Promise<{ segments: TimelineSegment[]; words: WordToken[]; brollSlots: BRollSlot[] }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.geminiKey) headers["x-gemini-key"] = params.geminiKey;

  const res = await fetch("/api/ai-edit", {
    method: "POST",
    headers,
    body: JSON.stringify({
      provider: params.provider,
      wavBase64: params.wavBase64,
      duration: params.duration,
      presetId: params.presetId,
      segments: params.segments,
      styleDNA: params.styleDNA,
      editCommand: params.editCommand,
      localEndpoint: params.localEndpoint,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "AI Edit request failed");
  }

  const edl = data.edl ?? {};
  const preset = ARCHETYPE_PRESETS[params.presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];

  const rawSegs = Array.isArray(edl.segments) ? edl.segments : params.segments;
  let prevZoomed = false;
  const segments: TimelineSegment[] = rawSegs.map((s: Record<string, unknown>, idx: number) => {
    const status = s.status === "cut" ? "cut" : "kept";
    let zoom = typeof s.zoomScale === "number" ? Math.min(1.2, Math.max(1.0, s.zoomScale)) : 1.0;
    if (zoom > 1.02 && prevZoomed) zoom = 1.0;
    prevZoomed = status === "kept" && zoom > 1.02;
    return {
      id: String(s.id || `seg-${idx + 1}`),
      start: Number(s.start ?? 0),
      end: Number(s.end ?? params.duration),
      status,
      originalStatus: status,
      aiDiffType: s.aiDiffType as TimelineSegment["aiDiffType"],
      aiLabel: typeof s.aiLabel === "string" ? s.aiLabel : undefined,
      zoomScale: zoom,
      zoomType: zoom > 1.02 ? preset.zoomType : "none",
    };
  });

  const rawWords = Array.isArray(edl.words) ? edl.words : [];
  const mappedWords: WordToken[] = rawWords.map((w: Record<string, unknown>, idx: number) => ({
    id: String(w.id || `w-${idx + 1}`),
    segmentId: String(w.segmentId || "seg-1"),
    text: String(w.text || ""),
    normalizedText: String(w.normalizedText || w.text || ""),
    start: Number(w.start ?? 0),
    end: Number(w.end ?? 0.3),
    confidence: typeof w.confidence === "number" ? w.confidence : 0.94,
    highlight: Boolean(w.highlight),
  }));

  const normalized = normalizeWordTokens(mappedWords, params.styleDNA?.spellingDictionary);
  const chunkSize = preset.maxWordsPerChunk;
  for (let i = 0; i < normalized.length; i += chunkSize) {
    const slice = normalized.slice(i, i + chunkSize);
    const hlIdx = pickChunkHighlightIndex(slice);
    slice.forEach((w, j) => {
      w.highlight = j === hlIdx;
    });
  }

  const rawBroll = Array.isArray(edl.brollSlots) ? edl.brollSlots : [];
  const brollSlots: BRollSlot[] = rawBroll
    .filter((b: Record<string, unknown>) => Number(b.start ?? 0) >= 3.0)
    .map((b: Record<string, unknown>, idx: number) => ({
      id: String(b.id || `br-${idx + 1}`),
      start: Number(b.start ?? 3.5),
      end: Number(b.end ?? 6.5),
      cueTitle: String(b.cueTitle || "B-Roll Proof"),
      cueDescription: String(b.cueDescription || "Drop supporting image or video clip"),
      fitMode: (b.fitMode as BRollSlot["fitMode"]) || preset.defaultBRollFit,
      kenBurns: true,
      mediaUrl: null,
      mediaType: "none",
      visualJob: (b.visualJob as BRollSlot["visualJob"]) || "PROVE",
    }));

  return { segments, words: normalized, brollSlots };
}
