"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, Download, Loader2, ShieldCheck, X } from "lucide-react";
import { useUIStore } from "@/stores/useUIStore";
import { useExportStore } from "@/stores/useExportStore";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { getCanvasDimensions, getKeptDuration, getKeptSegments } from "@/engine/zoomMath";
import { checkWebCodecsSupport, exportLocalMp4 } from "@/engine/localExporter";

export function ExportModal() {
  const open = useUIStore((s) => s.exportModalOpen);
  const setOpen = useUIStore((s) => s.setExportModalOpen);
  const exp = useExportStore();
  const segments = useTimelineStore((s) => s.segments);
  const projectTitle = useTimelineStore((s) => s.projectTitle);
  const aspectRatio = useStyleStore((s) => s.aspectRatio);
  const abortRef = useRef(null as AbortController | null);

  const dims = getCanvasDimensions(aspectRatio);
  const keptDur = getKeptDuration(segments);
  const keptCount = getKeptSegments(segments).length;

  useEffect(() => {
    if (!open) return;
    if (exp.status === "exporting" || exp.status === "done") return;
    exp.setExportState({ status: "checking", errorMessage: null });
    void checkWebCodecsSupport(dims.width, dims.height).then((ok) => {
      useExportStore.getState().setExportState({ status: ok ? "idle" : "unsupported" });
    });
  }, [open, dims.width, dims.height]);

  if (!open) return null;

  const handleClose = () => {
    if (exp.status === "exporting") {
      abortRef.current?.abort();
    }
    setOpen(false);
  };

  const handleStartExport = async () => {
    usePlaybackStore.getState().setPlaying(false);
    exp.resetExport();
    exp.setExportState({ status: "exporting", progressPct: 0, fps: 0, elapsedSec: 0 });
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const tl = useTimelineStore.getState();
      const st = useStyleStore.getState();
      const blob = await exportLocalMp4({
        source: tl.source,
        segments: tl.segments,
        words: tl.words,
        brollSlots: tl.brollSlots,
        aspectRatio: st.aspectRatio,
        presetId: st.presetId,
        captions: st.captions,
        safeZone: st.safeZone,
        audio: st.audio,
        signal: controller.signal,
        onProgress: (p) => useExportStore.getState().setExportState(p),
      });
      const url = URL.createObjectURL(blob);
      useExportStore.getState().setExportState({
        status: "done",
        progressPct: 100,
        downloadUrl: url,
        fileSizeBytes: blob.size,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Local export failed.";
      useExportStore.getState().setExportState({ status: "error", errorMessage: msg });
    }
  };

  const safeFile = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "cutframe"}-1080p.mp4`;
  const mbSize = (exp.fileSizeBytes / (1024 * 1024)).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-studio-panel border border-studio-border rounded-lg overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-studio-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-studio-text">Local 1080p MP4 Export</h2>
            <p className="text-[11px] font-mono text-studio-muted">
              {dims.width}×{dims.height} · 30fps · H.264/AAC · Zero Upload
            </p>
          </div>
          <button onClick={handleClose} className="p-1 text-studio-muted hover:text-studio-text">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center bg-studio-canvas border border-studio-border rounded p-2.5">
            <div>
              <p className="text-[10px] text-studio-muted uppercase">Kept Clips</p>
              <p className="font-mono text-xs tabular-nums text-studio-text">{keptCount}</p>
            </div>
            <div>
              <p className="text-[10px] text-studio-muted uppercase">Final Length</p>
              <p className="font-mono text-xs tabular-nums text-studio-text">{keptDur.toFixed(1)}s</p>
            </div>
            <div>
              <p className="text-[10px] text-studio-muted uppercase">Engine</p>
              <p className="font-mono text-xs text-green-400">WebCodecs</p>
            </div>
          </div>

          {exp.status === "checking" && (
            <div className="flex items-center gap-2 text-xs text-studio-secondary py-2">
              <Loader2 className="w-4 h-4 animate-spin text-studio-accent" />
              <span>Checking browser H.264 hardware encoder...</span>
            </div>
          )}

          {exp.status === "unsupported" && (
            <div className="rounded border border-studio-warn/50 bg-studio-warn/10 p-3 text-xs text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-studio-warn mt-0.5" />
              <p>
                This browser does not support WebCodecs H.264 encoding. Open this studio in Chrome, Edge, Brave, or Safari 17+ to export 1080p MP4 locally.
              </p>
            </div>
          )}

          {exp.status === "idle" && (
            <button
              onClick={handleStartExport}
              className="w-full py-2.5 rounded bg-studio-accent hover:bg-studio-accentHover text-white text-sm font-medium transition-colors"
            >
              Render & Export MP4 on Device
            </button>
          )}

          {exp.status === "exporting" && (
            <div className="space-y-2.5">
              <div className="w-full h-2 rounded bg-studio-canvas overflow-hidden border border-studio-border">
                <div
                  style={{ width: `${exp.progressPct}%` }}
                  className="h-full bg-studio-accent transition-all duration-150"
                />
              </div>
              <div className="flex items-center justify-between font-mono text-xs tabular-nums text-studio-secondary">
                <span>{exp.progressPct}%</span>
                <span>{exp.fps} fps</span>
                <span>{exp.elapsedSec.toFixed(1)}s elapsed</span>
              </div>
              <p className="text-[11px] text-studio-muted">
                Encoding frame {exp.currentFrame} / {exp.totalFrames} locally in browser memory...
              </p>
            </div>
          )}

          {exp.status === "error" && (
            <div className="space-y-2">
              <div className="rounded border border-studio-cut/50 bg-studio-cut/10 p-2.5 text-xs text-red-300">
                {exp.errorMessage}
              </div>
              <button
                onClick={handleStartExport}
                className="w-full py-2 rounded bg-studio-card hover:bg-studio-hover border border-studio-border text-xs text-studio-text"
              >
                Retry Export
              </button>
            </div>
          )}

          {exp.status === "done" && exp.downloadUrl && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded border border-studio-keep/50 bg-studio-keep/10 p-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <div>
                    <p className="text-xs font-semibold text-studio-text">MP4 Ready ({mbSize} MB)</p>
                    <p className="font-mono text-[10px] text-studio-secondary">
                      Rendered in {exp.elapsedSec.toFixed(1)}s @ {exp.fps} fps
                    </p>
                  </div>
                </div>
                <a
                  href={exp.downloadUrl}
                  download={safeFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-studio-accent hover:bg-studio-accentHover text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download MP4
                </a>
              </div>

              <div className="rounded border border-studio-border bg-studio-card p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-studio-text">
                  <ShieldCheck className="w-3.5 h-3.5 text-studio-accent" />
                  <span>₹199 / $5 One-Time Starter Pass (All Inclusive, No Auto-Renew)</span>
                </div>
                <p className="text-[11px] text-studio-secondary">
                  Unlock batch Hinglish AI transcripts, 4K local exports, and Premiere/Resolve XML in upcoming sprints — no subscription trap.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
