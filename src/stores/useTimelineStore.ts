import { create } from "zustand";
import { temporal } from "zundo";
import { produce } from "immer";
import { SANDBOX_PRESET } from "@/data/sandboxPreset";
import type { BRollFitMode, BRollSlot, ProjectSource, SegmentStatus, TimelineSegment, WordToken } from "@/types/studio";

interface TimelineState {
  projectTitle: string;
  source: ProjectSource;
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
  setProjectTitle: (title: string) => void;
  setSegmentStatus: (id: string, status: SegmentStatus) => void;
  resetSegmentStatus: (id: string) => void;
  splitSegmentAt: (timeSec: number) => void;
  trimSegment: (id: string, edge: "start" | "end", deltaSec: number) => void;
  toggleSegmentZoom: (id: string) => void;
  updateWordText: (id: string, newText: string) => void;
  deleteWord: (id: string) => void;
  updateBRollFit: (id: string, fitMode: BRollFitMode) => void;
  setBRollMedia: (id: string, url: string | null, type: "none" | "image" | "video", name?: string) => void;
  toggleBRollKenBurns: (id: string) => void;
  addBRollSlotAt: (startSec: number) => void;
  deleteBRollSlot: (id: string) => void;
  loadLocalVideo: (fileName: string, objectUrl: string, duration: number, width: number, height: number) => void;
  setAnalyzedSegments: (segments: TimelineSegment[]) => void;
  applyAIEdl: (payload: { segments?: TimelineSegment[]; words?: WordToken[]; brollSlots?: BRollSlot[] }) => void;
  resetToSandbox: () => void;
}

const DEFAULT_SOURCE: ProjectSource = {
  mode: "sandbox", fileName: "sandbox-talking-head.synthetic",
  objectUrl: null, duration: SANDBOX_PRESET.duration, width: 1080, height: 1920,
};

export const useTimelineStore = create<TimelineState>()(
  temporal(
    (set) => ({
      projectTitle: SANDBOX_PRESET.title, source: DEFAULT_SOURCE,
      segments: SANDBOX_PRESET.segments, words: SANDBOX_PRESET.words, brollSlots: SANDBOX_PRESET.brollSlots,

      setProjectTitle: (title) => set({ projectTitle: title }),
      setSegmentStatus: (id, status) => set(produce((s: TimelineState) => {
        const seg = s.segments.find((x) => x.id === id);
        if (seg) seg.status = status;
      })),
      resetSegmentStatus: (id) => set(produce((s: TimelineState) => {
        const seg = s.segments.find((x) => x.id === id);
        if (seg) seg.status = seg.originalStatus;
      })),
      splitSegmentAt: (timeSec) => set(produce((s: TimelineState) => {
        const idx = s.segments.findIndex((x) => timeSec > x.start + 0.2 && timeSec < x.end - 0.2);
        if (idx === -1) return;
        const orig = s.segments[idx];
        const t = Number(timeSec.toFixed(2));
        const right: TimelineSegment = { ...orig, id: `seg-${Date.now().toString(36)}`, start: t, zoomScale: 1.0, zoomType: "none" };
        orig.end = t;
        s.segments.splice(idx + 1, 0, right);
      })),
      trimSegment: (id, edge, deltaSec) => set(produce((s: TimelineState) => {
        const idx = s.segments.findIndex((x) => x.id === id);
        if (idx === -1) return;
        const seg = s.segments[idx];
        const prevEnd = idx > 0 ? s.segments[idx - 1].end : 0;
        const nextStart = idx < s.segments.length - 1 ? s.segments[idx + 1].start : s.source.duration;
        if (edge === "start") seg.start = Number(Math.max(prevEnd, Math.min(seg.end - 0.2, seg.start + deltaSec)).toFixed(2));
        else seg.end = Number(Math.min(nextStart, Math.max(seg.start + 0.2, seg.end + deltaSec)).toFixed(2));
      })),
      toggleSegmentZoom: (id) => set(produce((s: TimelineState) => {
        const seg = s.segments.find((x) => x.id === id);
        if (!seg) return;
        if (!seg.zoomScale || seg.zoomScale <= 1.02) { seg.zoomScale = 1.14; seg.zoomType = "punch"; }
        else if (seg.zoomType === "punch") { seg.zoomScale = 1.12; seg.zoomType = "smooth"; }
        else { seg.zoomScale = 1.0; seg.zoomType = "none"; }
      })),
      updateWordText: (id, newText) => set(produce((s: TimelineState) => {
        const w = s.words.find((x) => x.id === id);
        if (w) { w.text = newText; w.normalizedText = newText; w.lowConfidence = false; }
      })),
      deleteWord: (id) => set(produce((s: TimelineState) => { s.words = s.words.filter((w) => w.id !== id); })),
      updateBRollFit: (id, fitMode) => set(produce((s: TimelineState) => {
        const slot = s.brollSlots.find((x) => x.id === id);
        if (slot) slot.fitMode = fitMode;
      })),
      setBRollMedia: (id, url, type, name) => set(produce((s: TimelineState) => {
        const slot = s.brollSlots.find((x) => x.id === id);
        if (slot) { slot.mediaUrl = url; slot.mediaType = type; slot.mediaName = name; }
      })),
      toggleBRollKenBurns: (id) => set(produce((s: TimelineState) => {
        const slot = s.brollSlots.find((x) => x.id === id);
        if (slot) slot.kenBurns = !slot.kenBurns;
      })),
      addBRollSlotAt: (startSec) => set(produce((s: TimelineState) => {
        const start = Number(Math.max(0, Math.min(s.source.duration - 0.5, startSec)).toFixed(2));
        const end = Number(Math.min(s.source.duration, start + 3.0).toFixed(2));
        s.brollSlots.push({
          id: `br-${Date.now().toString(36)}`, start, end, cueTitle: `B-Roll @ ${start}s`,
          cueDescription: "Drop image or clip here", fitMode: "dual-blur", kenBurns: true,
          mediaUrl: null, mediaType: "none", visualJob: "PROVE",
        });
        s.brollSlots.sort((a, b) => a.start - b.start);
      })),
      deleteBRollSlot: (id) => set(produce((s: TimelineState) => { s.brollSlots = s.brollSlots.filter((x) => x.id !== id); })),
      loadLocalVideo: (fileName, objectUrl, duration, width, height) => set(produce((s: TimelineState) => {
        s.projectTitle = fileName.replace(/\.[^/.]+$/, "");
        s.source = { mode: "local-file", fileName, objectUrl, duration, width, height };
        s.segments = [{ id: "seg-1", start: 0, end: Number(duration.toFixed(2)), status: "kept", originalStatus: "kept", zoomScale: 1.0 }];
        s.words = []; s.brollSlots = [];
      })),
      setAnalyzedSegments: (segments) => set(produce((s: TimelineState) => { if (segments.length > 0) s.segments = segments; })),
      applyAIEdl: (payload) => set(produce((s: TimelineState) => {
        if (payload.segments && payload.segments.length > 0) s.segments = payload.segments;
        if (payload.words) s.words = payload.words;
        if (payload.brollSlots) s.brollSlots = payload.brollSlots;
      })),
      resetToSandbox: () => set({
        projectTitle: SANDBOX_PRESET.title, source: DEFAULT_SOURCE,
        segments: SANDBOX_PRESET.segments, words: SANDBOX_PRESET.words, brollSlots: SANDBOX_PRESET.brollSlots,
      }),
    }),
    { limit: 50, partialize: (state) => ({ segments: state.segments, words: state.words, brollSlots: state.brollSlots }) }
  )
);
