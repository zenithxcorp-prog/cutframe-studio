"use client";

import {
  Scissors, Trash2, RotateCcw, ZoomIn, ImagePlus,
  Undo2, Redo2, ChevronLeft, ChevronRight,
} from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { getActiveSegment } from "@/engine/zoomMath";

export function CapCutToolbar() {
  const segments = useTimelineStore((s) => s.segments);
  const splitSegmentAt = useTimelineStore((s) => s.splitSegmentAt);
  const setSegmentStatus = useTimelineStore((s) => s.setSegmentStatus);
  const trimSegment = useTimelineStore((s) => s.trimSegment);
  const toggleSegmentZoom = useTimelineStore((s) => s.toggleSegmentZoom);
  const addBRollSlotAt = useTimelineStore((s) => s.addBRollSlotAt);
  const uiTime = usePlaybackStore((s) => s.uiTime);

  const active = getActiveSegment(segments, uiTime);
  const isCut = active?.status === "cut";
  const zoomLabel =
    active?.zoomScale && active.zoomScale > 1.02
      ? `${active.zoomType === "smooth" ? "Smooth" : "Punch"} ${Math.round(active.zoomScale * 100)}%`
      : "Zoom";

  const handleUndo = () => useTimelineStore.temporal.getState().undo();
  const handleRedo = () => useTimelineStore.temporal.getState().redo();

  const btn =
    "inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-medium shrink-0 border border-studio-border bg-studio-card text-studio-text active:scale-95 transition";

  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-studio-canvas/90 border-b border-studio-border overflow-x-auto">
      <button type="button" onClick={handleUndo} className={btn} title="Undo">
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={handleRedo} className={btn} title="Redo">
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={() => splitSegmentAt(uiTime)}
        className={`${btn} border-blue-500/40 text-blue-300`}
      >
        <Scissors className="w-3.5 h-3.5" />
        <span>Split</span>
      </button>

      {active && (
        <button
          type="button"
          onClick={() => setSegmentStatus(active.id, isCut ? "kept" : "cut")}
          className={`${btn} ${isCut ? "border-green-500/50 text-green-300" : "border-red-500/40 text-red-300"}`}
        >
          {isCut ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
          <span>{isCut ? "Restore" : "Cut"}</span>
        </button>
      )}

      {active && (
        <div className="inline-flex items-center rounded border border-studio-border bg-studio-card shrink-0">
          <button
            type="button"
            onClick={() => trimSegment(active.id, "end", -0.2)}
            className="px-2 py-1.5 text-[11px] text-studio-secondary hover:text-studio-text"
            title="Trim -0.2s"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-studio-muted px-1">Trim</span>
          <button
            type="button"
            onClick={() => trimSegment(active.id, "end", 0.2)}
            className="px-2 py-1.5 text-[11px] text-studio-secondary hover:text-studio-text"
            title="Extend +0.2s"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {active && (
        <button
          type="button"
          onClick={() => toggleSegmentZoom(active.id)}
          className={`${btn} ${active.zoomScale && active.zoomScale > 1.02 ? "border-amber-500/50 text-amber-300" : ""}`}
        >
          <ZoomIn className="w-3.5 h-3.5" />
          <span>{zoomLabel}</span>
        </button>
      )}

      <button type="button" onClick={() => addBRollSlotAt(uiTime)} className={btn}>
        <ImagePlus className="w-3.5 h-3.5" />
        <span>+ B-Roll</span>
      </button>
    </div>
  );
}
