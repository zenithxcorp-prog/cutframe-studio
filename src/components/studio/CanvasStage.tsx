"use client";

import { useRef } from "react";
import { Pause, Play, Shield, SkipBack, SkipForward } from "lucide-react";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { useUIStore } from "@/stores/useUIStore";
import { formatTimecode, getKeptDuration } from "@/engine/zoomMath";
import { useStudioPlaybackLoop } from "@/components/studio/useStudioPlaybackLoop";
import type { AspectRatio, SafeZoneMode } from "@/types/studio";

const RATIOS: AspectRatio[] = ["9:16", "16:9", "1:1"];
const SAFE_ZONES: { id: SafeZoneMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "ig-reels", label: "IG Reels" },
  { id: "yt-shorts", label: "YT Shorts" },
  { id: "tiktok", label: "TikTok" },
  { id: "strict-ads", label: "Strict Ads" },
];

export function CanvasStage() {
  const canvasRef = useRef(null as HTMLCanvasElement | null);
  const videoRef = useRef(null as HTMLVideoElement | null);
  const stageBoxRef = useRef(null as HTMLDivElement | null);

  useStudioPlaybackLoop(canvasRef, videoRef);

  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const uiTime = usePlaybackStore((s) => s.uiTime);
  const duration = usePlaybackStore((s) => s.duration);
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const seekTo = usePlaybackStore((s) => s.seekTo);

  const source = useTimelineStore((s) => s.source);
  const segments = useTimelineStore((s) => s.segments);
  const aspectRatio = useStyleStore((s) => s.aspectRatio);
  const setAspectRatio = useStyleStore((s) => s.setAspectRatio);
  const safeZone = useStyleStore((s) => s.safeZone);
  const setSafeZone = useStyleStore((s) => s.setSafeZone);

  const splitWipeEnabled = useUIStore((s) => s.splitWipeEnabled);
  const splitWipePct = useUIStore((s) => s.splitWipePct);
  const setSplitWipePct = useUIStore((s) => s.setSplitWipePct);

  const keptDur = getKeptDuration(segments);

  const updateWipeFromPointer = (clientX: number) => {
    const box = stageBoxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setSplitWipePct(((clientX - box.left) / box.width) * 100);
  };

  const aspectClass =
    aspectRatio === "16:9"
      ? "aspect-video max-w-full max-h-full"
      : aspectRatio === "1:1"
        ? "aspect-square max-h-full max-w-full"
        : "aspect-[9/16] h-full max-h-[calc(100%-4px)]";

  return (
    <section className="h-full flex flex-col bg-studio-canvas overflow-hidden select-none">
      {/* Top Stage Controls: Aspect Ratio + Safe Zone */}
      <div className="px-3 py-2 border-b border-studio-border bg-studio-panel/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-studio-canvas border border-studio-border rounded p-0.5">
          {RATIOS.map((r) => (
            <button
              key={r}
              onClick={() => setAspectRatio(r)}
              className={`font-mono text-[11px] px-2 py-0.5 rounded transition-colors ${
                aspectRatio === r
                  ? "bg-studio-card text-studio-text font-medium"
                  : "text-studio-muted hover:text-studio-secondary"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          <Shield className="w-3.5 h-3.5 text-studio-muted shrink-0 mr-0.5" />
          {SAFE_ZONES.map((z) => (
            <button
              key={z.id}
              onClick={() => setSafeZone(z.id)}
              className={`text-[11px] px-2 py-0.5 rounded border whitespace-nowrap transition-colors ${
                safeZone === z.id
                  ? "border-studio-accent bg-studio-accent/15 text-studio-text"
                  : "border-studio-border bg-studio-canvas text-studio-muted hover:text-studio-secondary"
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Preview Canvas Container */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden">
        <div
          ref={stageBoxRef}
          className={`relative rounded-md overflow-hidden border border-studio-border bg-black shadow-2xl ${aspectClass}`}
          onPointerMove={(e) => {
            if (splitWipeEnabled && e.buttons === 1) updateWipeFromPointer(e.clientX);
          }}
          onPointerDown={(e) => {
            if (splitWipeEnabled) updateWipeFromPointer(e.clientX);
          }}
        >
          <canvas
            ref={canvasRef}
            onClick={() => {
              if (!splitWipeEnabled) togglePlay();
            }}
            className="w-full h-full block cursor-pointer"
          />

          {source.mode === "local-file" && source.objectUrl && (
            <video
              ref={videoRef}
              src={source.objectUrl}
              playsInline
              preload="auto"
              className="hidden"
            />
          )}

          {splitWipeEnabled && (
            <>
              <span className="absolute top-2 left-2 text-[10px] font-mono bg-black/75 text-studio-secondary px-1.5 py-0.5 rounded border border-studio-border pointer-events-none">
                RAW
              </span>
              <span className="absolute top-2 right-2 text-[10px] font-mono bg-studio-accent/90 text-white px-1.5 py-0.5 rounded pointer-events-none">
                AI EDIT
              </span>
              <div
                style={{ left: `${splitWipePct}%` }}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-10 rounded-full bg-studio-text text-studio-canvas flex items-center justify-center text-[10px] font-bold shadow cursor-ew-resize pointer-events-none"
              >
                ↔
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Transport Controls */}
      <div className="px-3 py-2 border-t border-studio-border bg-studio-panel/70 flex items-center justify-between gap-2 shrink-0">
        <div className="font-mono text-xs tabular-nums text-studio-text">
          {formatTimecode(uiTime)}
          <span className="text-studio-muted"> / {formatTimecode(duration)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => seekTo(Math.max(0, uiTime - 2))}
            className="p-1.5 rounded bg-studio-card hover:bg-studio-hover border border-studio-border text-studio-secondary hover:text-studio-text"
            title="Back 2s (J)"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={togglePlay}
            className="px-3.5 py-1.5 rounded bg-studio-accent hover:bg-studio-accentHover text-white inline-flex items-center gap-1.5 text-xs font-medium"
            title="Play / Pause (Space / K)"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? "Pause" : "Play"}</span>
          </button>
          <button
            onClick={() => seekTo(Math.min(duration, uiTime + 2))}
            className="p-1.5 rounded bg-studio-card hover:bg-studio-hover border border-studio-border text-studio-secondary hover:text-studio-text"
            title="Forward 2s (L)"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="font-mono text-[11px] tabular-nums text-studio-muted hidden sm:block">
          Kept {keptDur.toFixed(1)}s · {playbackRate}x
        </div>
      </div>
    </section>
  );
}
