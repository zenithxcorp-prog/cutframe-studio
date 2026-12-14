export type AspectRatio = "9:16" | "16:9" | "1:1";

export type SafeZoneMode =
  | "off"
  | "ig-reels"
  | "yt-shorts"
  | "tiktok"
  | "strict-ads";

export type WorkspaceMode = "smart" | "pro";

export type StylePresetId =
  | "clean-storytelling"
  | "hormozi-punch"
  | "premium-minimal";

export type BRollFitMode = "smart-fill" | "dual-blur" | "split-50-50";

export type AIDiffType =
  | "silence"
  | "bad-take"
  | "hook-moved"
  | "low-confidence";

export type SegmentStatus = "kept" | "cut" | "locked";

export type InspectorTab = "style" | "captions" | "broll" | "audio";

export type MobileTab = "transcript" | "style" | "captions" | "broll" | "export";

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
  aiDiffType?: AIDiffType;
  aiLabel?: string;
  zoomScale?: number;
  hookOrder?: number;
}

export interface BRollSlot {
  id: string;
  start: number;
  end: number;
  cueTitle: string;
  cueDescription: string;
  fitMode: BRollFitMode;
  mediaUrl: string | null;
  mediaType: "none" | "image" | "video";
  mediaName?: string;
  kenBurns: boolean;
}

export interface CaptionSettings {
  enabled: boolean;
  fontSize: number;
  yPositionPct: number;
  normalizeHinglish: boolean;
  maxWordsPerChunk: number;
}

export interface AudioSettings {
  proVoiceChain: boolean;
  bgmDuckingPct: number;
  muted: boolean;
  masterVolume: number;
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
