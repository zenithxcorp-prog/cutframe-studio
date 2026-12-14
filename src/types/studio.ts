export type AspectRatio = "9:16" | "16:9" | "1:1";
export type SafeZoneMode = "off" | "ig-reels" | "yt-shorts" | "tiktok" | "strict-ads";
export type WorkspaceMode = "smart" | "pro";
export type StylePresetId =
  | "clean-storytelling"
  | "hormozi-punch"
  | "premium-minimal"
  | "news-reaction"
  | "educator-tutorial"
  | "ugc-ad";
export type BRollFitMode = "smart-fill" | "dual-blur" | "split-50-50";
export type VisualJob = "PROVE" | "DEMONSTRATE" | "COMPARE" | "LOCATE" | "SIMPLIFY" | "CONTEXTUALIZE" | "NONE";
export type AIDiffType = "silence" | "silence-cut" | "bad-take" | "hook-moved" | "zoom-punch" | "broll-cue";
export type SegmentStatus = "kept" | "cut" | "locked";
export type InspectorTab = "style" | "captions" | "broll" | "audio";
export type MobileTab = "transcript" | "style" | "captions" | "broll" | "export";
export type AIProviderMode = "gemini-flash" | "local-termux";

export interface WordToken {
  id: string;
  segmentId: string;
  text: string;
  normalizedText: string;
  start: number;
  end: number;
  confidence: number;
  lowConfidence?: boolean;
  highlight?: boolean;
}

export interface TimelineSegment {
  id: string;
  start: number;
  end: number;
  status: SegmentStatus;
  originalStatus: SegmentStatus;
  defaultStatus?: SegmentStatus;
  hookOrder?: number;
  aiDiffType?: AIDiffType;
  aiLabel?: string;
  zoomScale?: number;
  zoomType?: "punch" | "smooth" | "none";
  eyeX?: number;
  eyeY?: number;
  jCutMs?: number;
  lCutMs?: number;
}

export interface BRollSlot {
  id: string;
  start: number;
  end: number;
  cueTitle: string;
  cueDescription: string;
  fitMode: BRollFitMode;
  kenBurns: boolean;
  mediaUrl: string | null;
  mediaType: "none" | "image" | "video";
  mediaName?: string;
  visualJob?: VisualJob;
}

export interface CaptionSettings {
  enabled: boolean;
  fontSize: number;
  yPositionPct: number;
  normalizeHinglish: boolean;
  maxWordsPerChunk: number;
  hookOnly?: boolean;
}

export interface AudioSettings {
  proVoiceChain: boolean;
  bgmDuckingPct: number;
  masterVolume: number;
  muted: boolean;
  voiceGender?: "male" | "female";
}

export interface ProjectSource {
  mode: "sandbox" | "local-file";
  fileName: string;
  objectUrl: string | null;
  duration: number;
  width: number;
  height: number;
}

export interface ExportStateData {
  status: "idle" | "checking" | "exporting" | "done" | "error" | "unsupported";
  progressPct: number;
  fps: number;
  elapsedSec: number;
  currentFrame: number;
  totalFrames: number;
  downloadUrl: string | null;
  fileSizeBytes: number;
  errorMessage: string | null;
}

export interface SandboxProject {
  title: string;
  duration: number;
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
}

export interface QCScorecard {
  total: number;
  visualLoadScore: number;
  overEdited: boolean;
  breakdown: {
    speech: number;
    audio: number;
    visual: number;
    captions: number;
    rhythm: number;
    meaning: number;
    exportReady: number;
  };
  alerts: string[];
}

export interface AdaptiveStyleDNA {
  version: "v2";
  videosEdited: number;
  preferredPreset: StylePresetId;
  preferredBRollFit: BRollFitMode;
  cutAggressiveness: number;
  zoomFrequency: number;
  captionsEnabledRate: number;
  spellingDictionary: Record<string, string>;
  brandVault: { name: string; accentHex: string; preset: StylePresetId }[];
  incognitoMode: boolean;
}
