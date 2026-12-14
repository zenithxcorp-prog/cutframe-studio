"use client";

import { useState } from "react";
import { Lock, Check, RotateCcw } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { formatTimecode } from "@/engine/zoomMath";
import type { TimelineSegment, WordToken } from "@/types/studio";

export function TranscriptPanel() {
  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const source = useTimelineStore((s) => s.source);
  const setSegmentStatus = useTimelineStore((s) => s.setSegmentStatus);
  const resetSegmentStatus = useTimelineStore((s) => s.resetSegmentStatus);
  const updateWordText = useTimelineStore((s) => s.updateWordText);

  const uiTime = usePlaybackStore((s) => s.uiTime);
  const seekTo = usePlaybackStore((s) => s.seekTo);
  const normalizeHinglish = useStyleStore((s) => s.captions.normalizeHinglish);

  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");

  const startEdit = (w: WordToken) => {
    setEditingWordId(w.id);
    setDraftText(normalizeHinglish ? w.normalizedText : w.text);
  };

  const commitEdit = (id: string) => {
    const trimmed = draftText.trim();
    if (trimmed) updateWordText(id, trimmed);
    setEditingWordId(null);
  };

  const chipColor = (seg: TimelineSegment) => {
    if (seg.status === "locked") return "border-studio-accent/60 text-studio-text bg-studio-accent/15";
    if (seg.status === "cut") return "border-studio-cut/50 text-red-400 bg-studio-cut/10";
    if (seg.aiDiffType === "hook-moved") return "border-studio-keep/50 text-green-400 bg-studio-keep/10";
    return "border-studio-border text-studio-secondary bg-studio-card";
  };

  return (
    <aside className="h-full flex flex-col bg-studio-panel border-r border-studio-border overflow-hidden">
      <div className="px-3 py-2.5 border-b border-studio-border flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-studio-text">
            Transcript & AI Diffs
          </h2>
          <p className="text-[11px] text-studio-muted">
            Click word to seek · Double-click amber word to fix
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-studio-muted">
          {segments.filter((s) => s.status !== "cut").length}/{segments.length} kept
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {source.mode === "local-file" && (
          <div className="text-[11px] text-studio-secondary bg-studio-card border border-studio-border rounded p-2.5">
            Local MP4 loaded ({source.fileName}). AI silence cut segments are active; captions overlay uses sample timing until Sprint 2 local ASR.
          </div>
        )}

        {segments.map((seg) => {
          const segWords = words.filter((w) => w.segmentId === seg.id);
          const isCurrent = uiTime >= seg.start && uiTime < seg.end;
          const isCut = seg.status === "cut";

          return (
            <div
              key={seg.id}
              className={`rounded-md border p-2.5 transition-colors ${
                isCurrent
                  ? "border-studio-accent/70 bg-studio-card"
                  : "border-studio-border bg-studio-canvas/60 hover:bg-studio-card/70"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    onClick={() => seekTo(seg.start)}
                    className="font-mono text-[11px] tabular-nums text-studio-muted hover:text-studio-text"
                  >
                    {formatTimecode(seg.start)}
                  </button>
                  {seg.aiLabel && (
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border truncate ${chipColor(seg)}`}>
                      {seg.aiLabel}
                    </span>
                  )}
                </div>

                {seg.aiDiffType && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setSegmentStatus(seg.id, "kept")}
                      className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
                        seg.status === "kept"
                          ? "border-studio-keep text-green-400 bg-studio-keep/15"
                          : "border-studio-border text-studio-secondary hover:text-studio-text"
                      }`}
                    >
                      <Check className="w-2.5 h-2.5" />
                      Keep
                    </button>
                    <button
                      onClick={() => resetSegmentStatus(seg.id)}
                      className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded border border-studio-border text-studio-secondary hover:text-studio-text transition-colors"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      Undo
                    </button>
                    <button
                      onClick={() => setSegmentStatus(seg.id, seg.status === "locked" ? "kept" : "locked")}
                      className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
                        seg.status === "locked"
                          ? "border-studio-accent text-blue-400 bg-studio-accent/15"
                          : "border-studio-border text-studio-secondary hover:text-studio-text"
                      }`}
                    >
                      <Lock className="w-2.5 h-2.5" />
                      Lock
                    </button>
                  </div>
                )}
              </div>

              {segWords.length === 0 ? (
                <button
                  onClick={() => seekTo(seg.start)}
                  className={`text-xs font-mono ${isCut ? "line-through text-studio-muted" : "text-studio-secondary"}`}
                >
                  [Silence · {(seg.end - seg.start).toFixed(1)}s]
                </button>
              ) : (
                <div className={`text-[13px] leading-relaxed flex flex-wrap gap-x-1 gap-y-0.5 ${isCut ? "opacity-45 line-through" : ""}`}>
                  {segWords.map((w) => {
                    const active = uiTime >= w.start && uiTime <= w.end;
                    const display = normalizeHinglish ? w.normalizedText : w.text;

                    if (editingWordId === w.id) {
                      return (
                        <input
                          key={w.id}
                          autoFocus
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          onBlur={() => commitEdit(w.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitEdit(w.id);
                            if (e.key === "Escape") setEditingWordId(null);
                          }}
                          className="bg-studio-canvas border border-studio-accent text-studio-text text-xs px-1 rounded w-24 outline-none"
                        />
                      );
                    }

                    return (
                      <span
                        key={w.id}
                        onClick={() => seekTo(w.start)}
                        onDoubleClick={() => startEdit(w)}
                        title={w.lowConfidence ? "Low-confidence Hinglish word — double-click to edit" : "Click to seek, double-click to edit"}
                        className={`cursor-pointer rounded px-0.5 transition-colors ${
                          active
                            ? "bg-studio-accent text-white"
                            : "hover:bg-studio-hover text-studio-text"
                        } ${w.lowConfidence ? "underline decoration-studio-warn decoration-2 underline-offset-4" : ""}`}
                      >
                        {display}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
