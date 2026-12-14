import type { BRollFitMode, SafeZoneMode, StylePresetId } from "@/types/studio";

export interface ArchetypePreset {
  id: StylePresetId;
  name: string;
  tagline: string;
  aslRangeSec: [number, number];
  defaultZoomScale: number;
  zoomType: "punch" | "smooth" | "none";
  captionsEnabled: boolean;
  hookOnlyCaptions: boolean;
  maxWordsPerChunk: number;
  defaultSafeZone: SafeZoneMode;
  defaultBRollFit: BRollFitMode;
  brollDensityPct: number;
  maxSfxPerMin: number;
  promptRules: string;
}

export const ARCHETYPE_PRESETS: Record<StylePresetId, ArchetypePreset> = {
  "clean-storytelling": {
    id: "clean-storytelling",
    name: "Clean Storytelling",
    tagline: "Hook-only captions, heavy B-Roll, preserve emotional pauses",
    aslRangeSec: [3.5, 6.0],
    defaultZoomScale: 1.1,
    zoomType: "smooth",
    captionsEnabled: true,
    hookOnlyCaptions: true,
    maxWordsPerChunk: 5,
    defaultSafeZone: "ig-reels",
    defaultBRollFit: "smart-fill",
    brollDensityPct: 50,
    maxSfxPerMin: 5,
    promptRules: "Preserve 1.0-1.5s pre-climax silences. Zero flashy emojis. Prioritize contextual B-roll after 3.0s.",
  },
  "hormozi-punch": {
    id: "hormozi-punch",
    name: "Hormozi 2.0 Punch",
    tagline: "Fast 2-3s cuts, 2-4 word ALL CAPS punch captions",
    aslRangeSec: [2.0, 3.0],
    defaultZoomScale: 1.15,
    zoomType: "punch",
    captionsEnabled: true,
    hookOnlyCaptions: false,
    maxWordsPerChunk: 3,
    defaultSafeZone: "yt-shorts",
    defaultBRollFit: "smart-fill",
    brollDensityPct: 30,
    maxSfxPerMin: 10,
    promptRules: "Tight silence cuts (>450ms). Alternate 100% -> 115% -> 100% punch zooms. Max 1 highlighted power word per chunk.",
  },
  "premium-minimal": {
    id: "premium-minimal",
    name: "Premium Minimal",
    tagline: "Calm authority, soft shadow text, slow 108% push-ins",
    aslRangeSec: [4.0, 7.0],
    defaultZoomScale: 1.08,
    zoomType: "smooth",
    captionsEnabled: true,
    hookOnlyCaptions: false,
    maxWordsPerChunk: 5,
    defaultSafeZone: "ig-reels",
    defaultBRollFit: "dual-blur",
    brollDensityPct: 25,
    maxSfxPerMin: 3,
    promptRules: "Sentence-case clean captions, zero emojis, smooth push-ins only, preserve rhetorical pauses.",
  },
  "news-reaction": {
    id: "news-reaction",
    name: "News / Reaction",
    tagline: "50/50 split-screen B-Roll + sharp keyword highlights",
    aslRangeSec: [2.5, 4.5],
    defaultZoomScale: 1.12,
    zoomType: "punch",
    captionsEnabled: true,
    hookOnlyCaptions: false,
    maxWordsPerChunk: 4,
    defaultSafeZone: "yt-shorts",
    defaultBRollFit: "split-50-50",
    brollDensityPct: 60,
    maxSfxPerMin: 7,
    promptRules: "Create split-screen B-roll cue slots for news/proofs/tweets after 3.0s. Highlight numbers and names.",
  },
  "educator-tutorial": {
    id: "educator-tutorial",
    name: "Educator / Tutorial",
    tagline: "Slower 5-10s pacing, boxed subtitles, anti-dizziness zoom cap",
    aslRangeSec: [5.0, 10.0],
    defaultZoomScale: 1.1,
    zoomType: "smooth",
    captionsEnabled: true,
    hookOnlyCaptions: false,
    maxWordsPerChunk: 6,
    defaultSafeZone: "ig-reels",
    defaultBRollFit: "dual-blur",
    brollDensityPct: 45,
    maxSfxPerMin: 4,
    promptRules: "Preserve pauses during explanations. Max 5 zoom cycles per 2 minutes. Clear step-by-step B-roll cues.",
  },
  "ugc-ad": {
    id: "ugc-ad",
    name: "UGC Direct-Response Ad",
    tagline: "0-3s Hook focus, Strict Ad bottom 35% safe zone, proof B-Roll",
    aslRangeSec: [1.8, 3.0],
    defaultZoomScale: 1.14,
    zoomType: "punch",
    captionsEnabled: true,
    hookOnlyCaptions: false,
    maxWordsPerChunk: 3,
    defaultSafeZone: "strict-ads",
    defaultBRollFit: "smart-fill",
    brollDensityPct: 50,
    maxSfxPerMin: 8,
    promptRules: "Strip dead greetings in 0-3s. Keep bottom 35% clear for CTA. Insert PROVE/COMPARE B-roll slots after 3.0s.",
  },
};

export const ARCHETYPE_LIST: ArchetypePreset[] = Object.values(ARCHETYPE_PRESETS);
