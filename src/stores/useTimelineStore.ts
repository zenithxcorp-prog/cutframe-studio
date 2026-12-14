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
          const d = Math.max(2, duration);
          const s1 = Number((d * 0.08).toFixed(2));
          const s2 = Number((d * 0.45).toFixed(2));
          const s3 = Number((d * 0.52).toFixed(2));
          s.segments = [
            { id: "loc-1", start: 0, end: s1, status: "cut", originalStatus: "cut", aiDiffType: "silence", aiLabel: `Cut Silence ${s1}s` },
            { id: "loc-2", start: s1, end: s2, status: "kept", originalStatus: "kept", zoomScale: 1.14 },
            { id: "loc-3", start: s2, end: s3, status: "cut", originalStatus: "cut", aiDiffType: "silence", aiLabel: `Cut Silence ${(s3 - s2).toFixed(1)}s` },
            { id: "loc-4", start: s3, end: d, status: "kept", originalStatus: "kept", zoomScale: 1.0 },
          ];
          s.brollSlots = [
            { id: "loc-b1", start: s1 + 1, end: Math.min(s2, s1 + 4), cueTitle: "Proof Overlay", cueDescription: "Local B-Roll slot on your imported video.", fitMode: "dual-blur", mediaUrl: null, mediaType: "none", kenBurns: true },
          ];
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
