import { extractMonoWav12k } from "@/engine/extractAudio";
import { analyzeAdaptiveSilence } from "@/engine/silenceEngine";
import { normalizeWordTokens, pickChunkHighlightIndex } from "@/engine/hinglishNormalizer";
import { sanitizeEdlOutput } from "@/engine/edlSanitizer";
import { ARCHETYPE_PRESETS } from "@/data/archetypePresets";
import type {
  AdaptiveStyleDNA, AIProviderMode, BRollSlot,
  StylePresetId, TimelineSegment, WordToken,
} from "@/types/studio";

export interface LocalAudioScanResult {
  wavBase64: string;
  wavBytes: number;
  segments: TimelineSegment[];
  thresholdDb: number;
}

export async function scanLocalVideoAudio(
  objectUrl: string, duration: number, presetId: StylePresetId
): Promise<LocalAudioScanResult> {
  const extracted = await extractMonoWav12k(objectUrl);
  const preset = ARCHETYPE_PRESETS[presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
  const minSil = preset.aslRangeSec[0] >= 4.0 ? 0.65 : 0.48;
  const { segments, thresholdDb } = analyzeAdaptiveSilence(
    extracted.samples, extracted.sampleRate, duration,
    { minSilenceSec: minSil, stripOpeningSilence: true }
  );
  return { wavBase64: extracted.wavBase64, wavBytes: extracted.wavBytes, segments, thresholdDb };
}

export async function requestAIEdit(params: {
  provider: AIProviderMode;
  geminiKey?: string;
  groqKey?: string;
  localEndpoint?: string;
  wavBase64?: string;
  duration: number;
  presetId: StylePresetId;
  segments: TimelineSegment[];
  words?: WordToken[];
  brollSlots?: BRollSlot[];
  styleDNA?: AdaptiveStyleDNA;
  editCommand?: string;
}): Promise<{ segments: TimelineSegment[]; words: WordToken[]; brollSlots: BRollSlot[] }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.geminiKey) headers["x-gemini-key"] = params.geminiKey;
  if (params.groqKey) headers["x-groq-key"] = params.groqKey;

  const res = await fetch("/api/ai-edit", {
    method: "POST",
    headers,
    body: JSON.stringify({
      provider: params.provider,
      wavBase64: params.wavBase64,
      duration: params.duration,
      presetId: params.presetId,
      segments: params.segments,
      words: params.words,
      brollSlots: params.brollSlots,
      styleDNA: params.styleDNA,
      editCommand: params.editCommand,
      localEndpoint: params.localEndpoint,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || "AI Edit request failed");

  const clean = sanitizeEdlOutput(data.edl ?? {}, params.duration, params.segments);
  const preset = ARCHETYPE_PRESETS[params.presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
  const normalized = normalizeWordTokens(clean.words, params.styleDNA?.spellingDictionary);
  const chunkSize = preset.maxWordsPerChunk || 3;
  for (let i = 0; i < normalized.length; i += chunkSize) {
    const slice = normalized.slice(i, i + chunkSize);
    const hlIdx = pickChunkHighlightIndex(slice);
    slice.forEach((w, j) => { w.highlight = j === hlIdx; });
  }
  return { segments: clean.segments, words: normalized, brollSlots: clean.brollSlots };
}
