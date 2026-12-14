import { create } from "zustand";
import { temporal } from "zundo";
import { produce } from "immer";
import { SANDBOX_PRESET } from "@/data/sandboxPreset";
import type {
  BRollFitMode,
  BRollSlot,
  ProjectSource,
  SegmentStatus,
  TimelineSegment,
  WordToken,
} from "@/types/studio";

interface TimelineState {
  projectTitle: string;
  source: ProjectSource;
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
  setProjectTitle: (title: string) => void;
  setSegmentStatus: (id: string, status: SegmentStatus) => void;
  resetSegmentStatus: (id: string) => void;
  updateWordText: (id: string, newText: string) => void;
  updateBRollFit: (id: string, fitMode: BRollFitMode) => void;
  setBRollMedia: (id: string, url: string | null, type: "none" | "image" | "video", name?: string) => void;
  toggleBRollKenBurns: (id: string) => void;
  loadLocalVideo: (fileName: string, objectUrl: string, duration: number, width: number, height: number) => void;
  setAnalyzedSegments: (segments: TimelineSegment[]) => void;
  applyAIEdl: (payload: { segments?: TimelineSegment[]; words?: WordToken[]; brollSlots?: BRollSlot[] }) => void;
  resetToSandbox: () => void;
}

const DEFAULT_SOURCE: ProjectSource = {
  mode: "sandbox",
  fileName: "sandbox-talking-head.synthetic",
  objectUrl: null,
  duration: SANDBOX_PRESET.duration,
  width: 1080,
  height: 1920,
};

export const useTimelineStore = create<TimelineState>()(
  temporal(
    (set) => ({
      projectTitle: SANDBOX_PRESET.title,
      source: DEFAULT_SOURCE,
      segments: SANDBOX_PRESET.segments,
      words: SANDBOX_PRESET.words,
      brollSlots: SANDBOX_PRESET.brollSlots,

      setProjectTitle: (title) => set({ projectTitle: title }),

      setSegmentStatus: (id, status) =>
        set(produce((s: TimelineState) => {
          const seg = s.segments.find((x) => x.id === id);
          if (seg) seg.status = status;
        })),

      resetSegmentStatus: (id) =>
        set(produce((s: TimelineState) => {
          const seg = s.segments.find((x) => x.id === id);
          if (seg) seg.status = seg.originalStatus;
        })),

      updateWordText: (id, newText) =>
        set(produce((s: TimelineState) => {
          const w = s.words.find((x) => x.id === id);
          if (w) {
            w.text = newText;
            w.normalizedText = newText;
            w.lowConfidence = false;
          }
        })),

      updateBRollFit: (id, fitMode) =>
        set(produce((s: TimelineState) => {
          const slot = s.brollSlots.find((x) => x.id === id);
          if (slot) slot.fitMode = fitMode;
        })),

      setBRollMedia: (id, url, type, name) =>
        set(produce((s: TimelineState) => {
          const slot = s.brollSlots.find((x) => x.id === id);
          if (slot) {
            slot.mediaUrl = url;
            slot.mediaType = type;
            slot.mediaName = name;
          }
        })),

      toggleBRollKenBurns: (id) =>
        set(produce((s: TimelineState) => {
          const slot = s.brollSlots.find((x) => x.id === id);
          if (slot) slot.kenBurns = !slot.kenBurns;
        })),

      loadLocalVideo: (fileName, objectUrl, duration, width, height) =>
        set(produce((s: TimelineState) => {
          s.projectTitle = fileName.replace(/\.[^/.]+$/, "");
          s.source = { mode: "local-file", fileName, objectUrl, duration, width, height };
          s.segments = [
            { id: "seg-1", start: 0, end: Number(duration.toFixed(2)), status: "kept", originalStatus: "kept", zoomScale: 1.0 },
          ];
          s.words = [];
          s.brollSlots = [];
        })),

      setAnalyzedSegments: (segments) =>
        set(produce((s: TimelineState) => {
          if (segments.length > 0) s.segments = segments;
        })),

      applyAIEdl: (payload) =>
        set(produce((s: TimelineState) => {
          if (payload.segments && payload.segments.length > 0) s.segments = payload.segments;
          if (payload.words) s.words = payload.words;
          if (payload.brollSlots) s.brollSlots = payload.brollSlots;
        })),

      resetToSandbox: () =>
        set({
          projectTitle: SANDBOX_PRESET.title,
          source: DEFAULT_SOURCE,
          segments: SANDBOX_PRESET.segments,
          words: SANDBOX_PRESET.words,
          brollSlots: SANDBOX_PRESET.brollSlots,
        }),
    }),
    {
      limit: 50,
      partialize: (state) => ({
        segments: state.segments,
        words: state.words,
        brollSlots: state.brollSlots,
      }),
    }
  )
);
