"use client";

import { useRef } from "react";
import { ZoomIn } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useUIStore } from "@/stores/useUIStore";
import { formatTimecode, getActiveSegment } from "@/engine/zoomMath";
import { CapCutToolbar } from "@/components/timeline/CapCutToolbar";

export function TimelineDock({ compact = false }: { compact?: boolean }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const uiTime = usePlaybackStore((s) => s.uiTime);
  const duration = usePlaybackStore((s) => s.duration);
  const seekTo = usePlaybackStore((s) => s.seekTo);

  const wsMode = useUIStore((s) => s.workspaceMode); const mode = compact ? "smart" : wsMode;
  const zoom = useUIStore((s) => s.timelineZoom);
  const setZoom = useUIStore((s) => s.setTimelineZoom);

  const safeDur = Math.max(0.1, duration);
  const playheadPct = Math.max(0, Math.min(100, (uiTime / safeDur) * 100));
  const activeSeg = getActiveSegment(segments, uiTime);

  const scrubAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekTo(ratio * safeDur);
  };

  return (
    <section
      className={`shrink-0 bg-studio-panel border-t border-studio-border flex flex-col select-none ${
        compact ? "h-[138px]" : mode === "pro" ? "h-[280px]" : "h-[158px]"
      }`}
    >
      <CapCutToolbar />

      {!compact && (
        <div className="h-8 px-3 border-b border-studio-border bg-studio-canvas/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-secondary">
              {mode === "pro" ? "Pro 5-Track Timeline" : "Magnetic Timeline"}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-studio-muted">
              {formatTimecode(uiTime)} / {formatTimecode(safeDur)}
            </span>
          </div>
          {mode === "pro" ? (
            <div className="flex items-center gap-1.5 text-studio-secondary">
              <ZoomIn className="w-3.5 h-3.5" />
              <input type="range" min={1} max={4} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24" />
              <span className="font-mono text-[10px] w-7">{zoom.toFixed(1)}x</span>
            </div>
          ) : (
            <span className="text-[10px] font-mono text-studio-muted hidden sm:inline">Shift+P for 5-Track Pro Mode</span>
          )}
        </div>
      )}

      <div className="flex-1 overflow-x-auto overflow-y-hidden px-2.5 py-1.5">
        <div
          ref={trackRef}
          onPointerDown={(e) => { draggingRef.current = true; scrubAt(e.clientX); }}
          onPointerMove={(e) => { if (draggingRef.current) scrubAt(e.clientX); }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerLeave={() => { draggingRef.current = false; }}
          style={{ width: mode === "pro" ? `${zoom * 100}%` : "100%", touchAction: "none" }}
          className="relative h-full min-w-full cursor-pointer"
        >
          <div style={{ left: `${playheadPct}%` }} className="absolute top-0 bottom-0 w-0.5 bg-studio-accent z-20 pointer-events-none">
            <div className="w-2.5 h-2.5 -ml-[4px] -mt-1 rounded-sm bg-studio-accent" />
          </div>

          {mode === "smart" ? (
            <div className="h-full flex flex-col justify-center gap-1">
              <div className="relative h-8 rounded bg-studio-canvas border border-studio-border overflow-hidden">
                {segments.map((seg) => {
                  const left = (seg.start / safeDur) * 100;
                  const width = Math.max(0.8, ((seg.end - seg.start) / safeDur) * 100);
                  const isCut = seg.status === "cut";
                  const isActive = activeSeg?.id === seg.id;
                  return (
                    <div
                      key={seg.id}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className={`absolute top-0.5 bottom-0.5 px-1 flex items-center text-[10px] font-mono truncate border-r border-studio-canvas ${
                        isCut
                          ? "bg-red-500/20 text-red-400 line-through"
                          : isActive
                            ? "bg-blue-600/35 text-blue-100 border border-blue-400/70"
                            : "bg-studio-card text-studio-text border border-studio-border"
                      }`}
                    >
                      {isCut ? "Cut" : seg.zoomScale && seg.zoomScale > 1.02 ? `Z ${Math.round(seg.zoomScale * 100)}%` : seg.aiLabel || "Clip"}
                    </div>
                  );
                })}
              </div>

              <div className="relative h-4 rounded bg-studio-canvas/80 border border-studio-border/60 overflow-hidden">
                {brollSlots.map((b) => (
                  <div
                    key={b.id}
                    style={{ left: `${(b.start / safeDur) * 100}%`, width: `${Math.max(1.5, ((b.end - b.start) / safeDur) * 100)}%` }}
                    className={`absolute top-0.5 bottom-0.5 rounded-sm px-1 text-[9px] font-mono truncate flex items-center ${
                      b.mediaUrl ? "bg-green-500/40 text-green-200" : "bg-amber-500/30 text-amber-200"
                    }`}
                  >
                    {b.cueTitle}
                  </div>
                ))}
              </div>

              <div className="relative h-3 rounded bg-studio-canvas/70 border border-studio-border/50 overflow-hidden">
                {words.map((w) => (
                  <div
                    key={w.id}
                    style={{ left: `${(w.start / safeDur) * 100}%`, width: `${Math.max(0.6, ((w.end - w.start) / safeDur) * 100)}%` }}
                    className={`absolute top-0.5 bottom-0.5 rounded-sm ${w.highlight ? "bg-amber-400/80" : "bg-blue-400/50"}`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full grid grid-rows-4 gap-1">
              {[
                { id: "V3", label: "V3 Captions" },
                { id: "V2", label: "V2 B-Roll" },
                { id: "V1", label: "V1 A-Roll" },
                { id: "A1", label: "A1 Voice" },
              ].map((track) => (
                <div key={track.id} className="relative rounded bg-studio-canvas border border-studio-border/80 flex items-center overflow-hidden">
                  <span className="sticky left-0 z-10 px-2 text-[10px] font-mono text-studio-muted bg-studio-panel/95 border-r border-studio-border h-full flex items-center w-24 shrink-0">
                    {track.label}
                  </span>
                  <div className="relative flex-1 h-full">
                    {track.id === "V3" && words.map((w) => (
                      <div key={w.id} style={{ left: `${(w.start / safeDur) * 100}%`, width: `${Math.max(0.8, ((w.end - w.start) / safeDur) * 100)}%` }} className={`absolute top-1 bottom-1 rounded-sm ${w.highlight ? "bg-amber-400/80" : "bg-blue-500/50"}`} />
                    ))}
                    {track.id === "V2" && brollSlots.map((b) => (
                      <div key={b.id} style={{ left: `${(b.start / safeDur) * 100}%`, width: `${Math.max(1.5, ((b.end - b.start) / safeDur) * 100)}%` }} className={`absolute top-0.5 bottom-0.5 rounded px-1 text-[10px] font-mono flex items-center truncate border ${b.mediaUrl ? "bg-green-500/25 border-green-500 text-green-300" : "bg-studio-card border-studio-border text-studio-secondary"}`}>
                        {b.cueTitle}
                      </div>
                    ))}
                    {track.id === "V1" && segments.map((seg) => (
                      <div key={seg.id} style={{ left: `${(seg.start / safeDur) * 100}%`, width: `${Math.max(0.8, ((seg.end - seg.start) / safeDur) * 100)}%` }} className={`absolute top-0.5 bottom-0.5 px-1 text-[10px] font-mono flex items-center truncate border-r border-studio-canvas ${seg.status === "cut" ? "bg-red-500/20 text-red-400 line-through" : activeSeg?.id === seg.id ? "bg-blue-600/35 text-blue-100" : "bg-studio-card text-studio-text"}`}>
                        {seg.aiLabel || "A-Roll"}
                      </div>
                    ))}
                    {track.id === "A1" && segments.map((seg) => (
                      <div key={seg.id} style={{ left: `${(seg.start / safeDur) * 100}%`, width: `${Math.max(0.8, ((seg.end - seg.start) / safeDur) * 100)}%` }} className={`absolute top-1 bottom-1 rounded-sm ${seg.status === "cut" ? "bg-studio-border/40" : "bg-green-600/40 border border-green-500/40"}`} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
