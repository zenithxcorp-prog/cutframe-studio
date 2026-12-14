"use client";

import { useRef } from "react";
import { FileCode2, ZoomIn } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useUIStore } from "@/stores/useUIStore";
import { formatTimecode } from "@/engine/zoomMath";

export function TimelineDock() {
  const trackRef = useRef(null as HTMLDivElement | null);
  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const uiTime = usePlaybackStore((s) => s.uiTime);
  const duration = usePlaybackStore((s) => s.duration);
  const seekTo = usePlaybackStore((s) => s.seekTo);

  const mode = useUIStore((s) => s.workspaceMode);
  const zoom = useUIStore((s) => s.timelineZoom);
  const setZoom = useUIStore((s) => s.setTimelineZoom);

  const safeDur = Math.max(0.1, duration);
  const playheadPct = Math.max(0, Math.min(100, (uiTime / safeDur) * 100));

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * safeDur);
  };

  return (
    <section
      className={`shrink-0 bg-studio-panel border-t border-studio-border flex flex-col select-none transition-all ${
        mode === "pro" ? "h-[260px]" : "h-[128px]"
      }`}
    >
      {/* Header / Pro 40px Utility Bar */}
      <div className="h-10 px-3 border-b border-studio-border bg-studio-canvas/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-secondary">
            {mode === "pro" ? "Pro Multi-Track Timeline" : "Magnetic Timeline"}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-studio-muted">
            {formatTimecode(uiTime)} / {formatTimecode(safeDur)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {mode === "pro" && (
            <>
              <div className="flex items-center gap-1.5 text-studio-secondary">
                <ZoomIn className="w-3.5 h-3.5" />
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.25}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-24"
                />
                <span className="font-mono text-[10px] w-7">{zoom.toFixed(1)}x</span>
              </div>
              <button
                disabled
                className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded border border-studio-border bg-studio-card text-studio-muted cursor-not-allowed"
                title="Planned for Sprint 3"
              >
                <FileCode2 className="w-3 h-3" />
                <span>Export Premiere/Resolve XML (Coming in Sprint 3)</span>
              </button>
            </>
          )}
          {mode === "smart" && (
            <span className="text-[11px] font-mono text-studio-muted hidden sm:inline">
              Press Shift+P for 5-Track Pro Mode
            </span>
          )}
        </div>
      </div>

      {/* Tracks Viewport */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-2.5">
        <div
          ref={trackRef}
          onClick={handleScrub}
          style={{ width: mode === "pro" ? `${zoom * 100}%` : "100%" }}
          className="relative h-full min-w-full cursor-pointer"
        >
          {/* Playhead */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-studio-accent z-20 pointer-events-none"
          >
            <div className="w-2.5 h-2.5 -ml-[4px] -mt-1 rounded-sm bg-studio-accent" />
          </div>

          {mode === "smart" ? (
            <div className="h-full flex flex-col justify-center gap-2">
              {/* Single Magnetic A-Roll Row */}
              <div className="relative h-9 rounded bg-studio-canvas border border-studio-border overflow-hidden">
                {segments.map((seg) => {
                  const left = (seg.start / safeDur) * 100;
                  const width = ((seg.end - seg.start) / safeDur) * 100;
                  const isCut = seg.status === "cut";
                  return (
                    <div
                      key={seg.id}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className={`absolute top-0.5 bottom-0.5 px-1.5 flex items-center text-[10px] font-mono truncate border-r border-studio-canvas ${
                        isCut
                          ? "bg-studio-cut/20 text-red-400/80 line-through"
                          : seg.status === "locked"
                            ? "bg-studio-accent/30 text-blue-200 border border-studio-accent/50"
                            : "bg-studio-card text-studio-text border border-studio-border"
                      }`}
                    >
                      {seg.aiLabel || (seg.zoomScale && seg.zoomScale > 1 ? `Zoom ${Math.round(seg.zoomScale * 100)}%` : "Kept")}
                    </div>
                  );
                })}
              </div>

              {/* Compact Captions Strip */}
              <div className="relative h-4 rounded bg-studio-canvas/80 border border-studio-border/60 overflow-hidden">
                {words.map((w) => (
                  <div
                    key={w.id}
                    style={{
                      left: `${(w.start / safeDur) * 100}%`,
                      width: `${Math.max(0.6, ((w.end - w.start) / safeDur) * 100)}%`,
                    }}
                    className={`absolute top-0.5 bottom-0.5 rounded-sm ${
                      w.lowConfidence ? "bg-studio-warn/80" : "bg-studio-secondary/45"
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full grid grid-rows-5 gap-1">
              {[
                { id: "V3", label: "V3 Captions/GFX" },
                { id: "V2", label: "V2 B-Roll" },
                { id: "V1", label: "V1 A-Roll" },
                { id: "A1", label: "A1 Dialogue" },
                { id: "A2", label: "A2 BGM/SFX" },
              ].map((track) => (
                <div
                  key={track.id}
                  className="relative rounded bg-studio-canvas border border-studio-border/80 flex items-center overflow-hidden"
                >
                  <span className="sticky left-0 z-10 px-2 text-[10px] font-mono text-studio-muted bg-studio-panel/95 border-r border-studio-border h-full flex items-center w-28 shrink-0">
                    {track.label}
                  </span>

                  <div className="relative flex-1 h-full">
                    {track.id === "V3" &&
                      words.map((w) => (
                        <div
                          key={w.id}
                          style={{ left: `${(w.start / safeDur) * 100}%`, width: `${Math.max(0.8, ((w.end - w.start) / safeDur) * 100)}%` }}
                          className={`absolute top-1 bottom-1 rounded-sm ${w.lowConfidence ? "bg-studio-warn/80" : "bg-blue-500/50"}`}
                        />
                      ))}

                    {track.id === "V2" &&
                      brollSlots.map((b) => (
                        <div
                          key={b.id}
                          style={{ left: `${(b.start / safeDur) * 100}%`, width: `${((b.end - b.start) / safeDur) * 100}%` }}
                          className={`absolute top-0.5 bottom-0.5 rounded px-1.5 text-[10px] font-mono flex items-center truncate border ${
                            b.mediaUrl ? "bg-studio-keep/25 border-studio-keep text-green-300" : "bg-studio-card border-studio-border text-studio-secondary"
                          }`}
                        >
                          {b.cueTitle}
                        </div>
                      ))}

                    {track.id === "V1" &&
                      segments.map((seg) => (
                        <div
                          key={seg.id}
                          style={{ left: `${(seg.start / safeDur) * 100}%`, width: `${((seg.end - seg.start) / safeDur) * 100}%` }}
                          className={`absolute top-0.5 bottom-0.5 px-1 text-[10px] font-mono flex items-center truncate border-r border-studio-canvas ${
                            seg.status === "cut" ? "bg-studio-cut/20 text-red-400 line-through" : "bg-studio-card text-studio-text"
                          }`}
                        >
                          {seg.aiLabel || "A-Roll"}
                        </div>
                      ))}

                    {track.id === "A1" &&
                      segments.map((seg) => (
                        <div
                          key={seg.id}
                          style={{ left: `${(seg.start / safeDur) * 100}%`, width: `${((seg.end - seg.start) / safeDur) * 100}%` }}
                          className={`absolute top-1 bottom-1 rounded-sm ${
                            seg.status === "cut" ? "bg-studio-border/40" : "bg-green-600/40 border border-green-500/40"
                          }`}
                        />
                      ))}

                    {track.id === "A2" && (
                      <div className="absolute inset-y-1.5 left-0 right-0 rounded-sm bg-studio-secondary/20 border border-studio-border px-2 text-[9px] font-mono text-studio-muted flex items-center">
                        Auto-Ducked Studio BGM Bed
                      </div>
                    )}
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
