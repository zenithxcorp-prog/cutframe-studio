"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, Download, FileCode2, FileJson, FileText, Loader2, ShieldCheck, X } from "lucide-react";
import { useUIStore } from "@/stores/useUIStore";
import { useExportStore } from "@/stores/useExportStore";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { useStyleDNAStore } from "@/stores/useStyleDNAStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { getCanvasDimensions, getKeptDuration, getKeptSegments } from "@/engine/zoomMath";
import { checkWebCodecsSupport, exportLocalMp4, type LocalExportParams } from "@/engine/localExporter";
import { exportWithMediaRecorder } from "@/engine/mediaRecorderFallback";
import { generateFcp7Xml } from "@/engine/xmlExporter";
import { downloadTextFile, generateSrtSubtitles } from "@/engine/srtExporter";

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

  const slug = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "cutframe";

  const handleClose = () => {
    if (exp.status === "exporting") abortRef.current?.abort();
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
      const exportOpts: LocalExportParams = {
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
      };
      let blob: Blob;
      try {
        blob = await exportLocalMp4(exportOpts);
      } catch (wcErr) {
        if (controller.signal.aborted) throw wcErr;
        blob = await exportWithMediaRecorder(exportOpts);
      }
      const url = URL.createObjectURL(blob);
      useStyleDNAStore.getState().markVideoExported();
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

  const handleXmlExport = () => {
    const tl = useTimelineStore.getState();
    const xml = generateFcp7Xml({
      projectTitle: tl.projectTitle,
      fileName: tl.source.fileName,
      aspectRatio,
      segments: tl.segments,
      fps: 30,
    });
    downloadTextFile(xml, `${slug}-premiere-resolve.xml`, "application/xml");
  };

  const handleSrtExport = () => {
    const tl = useTimelineStore.getState();
    const st = useStyleStore.getState();
    const srt = generateSrtSubtitles(tl.segments, tl.words, st.captions);
    downloadTextFile(srt || "1\n00:00:00,000 --> 00:00:02,000\nNo captions generated yet.\n", `${slug}-captions.srt`, "text/plain");
  };

  const handleJsonExport = () => {
    const tl = useTimelineStore.getState();
    const st = useStyleStore.getState();
    const dna = useStyleDNAStore.getState().dna;
    const payload = JSON.stringify({ projectTitle: tl.projectTitle, presetId: st.presetId, segments: tl.segments, words: tl.words, styleDNA: dna }, null, 2);
    downloadTextFile(payload, `${slug}-project.json`, "application/json");
  };

  const mbSize = (exp.fileSizeBytes / (1024 * 1024)).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
      <div className="w-full max-w-md bg-studio-panel border border-studio-border rounded-lg overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-studio-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-studio-text">Local Studio Export</h2>
            <p className="text-[11px] font-mono text-studio-muted">
              {dims.width}×{dims.height} · 30fps · Zero Cloud Upload
            </p>
          </div>
          <button onClick={handleClose} className="p-1 text-studio-muted hover:text-studio-text">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-2 text-center bg-studio-canvas border border-studio-border rounded p-2">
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
              <p className="font-mono text-xs text-green-400">Local 1080p</p>
            </div>
          </div>

          {exp.status === "checking" && (
            <div className="flex items-center gap-2 text-xs text-studio-secondary py-1">
              <Loader2 className="w-4 h-4 animate-spin text-studio-accent" />
              <span>Checking browser H.264 encoder...</span>
            </div>
          )}

          {exp.status === "unsupported" && (
            <div className="rounded border border-studio-warn/50 bg-studio-warn/10 p-2.5 text-xs text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-studio-warn mt-0.5" />
              <p>WebCodecs H.264 not supported on this browser. Using Mobile Compatibility Renderer below.</p>
            </div>
          )}
          {exp.status === "unsupported" && (
            <button onClick={handleStartExport} className="w-full py-2.5 rounded bg-studio-accent hover:bg-studio-accentHover text-white text-sm font-medium">
              Render Video (Mobile Compatibility Mode)
            </button>
          )}

          {exp.status === "idle" && (
            <button
              onClick={handleStartExport}
              className="w-full py-2.5 rounded bg-studio-accent hover:bg-studio-accentHover text-white text-sm font-medium transition-colors"
            >
              Render &amp; Export 1080p MP4
            </button>
          )}

          {exp.status === "exporting" && (
            <div className="space-y-2">
              <div className="w-full h-2 rounded bg-studio-canvas overflow-hidden border border-studio-border">
                <div style={{ width: `${exp.progressPct}%` }} className="h-full bg-studio-accent transition-all duration-150" />
              </div>
              <div className="flex items-center justify-between font-mono text-xs tabular-nums text-studio-secondary">
                <span>{exp.progressPct}%</span>
                <span>{exp.fps} fps</span>
                <span>{exp.elapsedSec.toFixed(1)}s</span>
              </div>
            </div>
          )}

          {exp.status === "error" && (
            <div className="space-y-2">
              <div className="rounded border border-studio-cut/50 bg-studio-cut/10 p-2.5 text-xs text-red-300">{exp.errorMessage}</div>
              <button onClick={handleStartExport} className="w-full py-2 rounded bg-studio-card border border-studio-border text-xs text-studio-text">
                Retry Local MP4 Export
              </button>
            </div>
          )}

          {exp.status === "done" && exp.downloadUrl && (
            <div className="flex items-center justify-between rounded border border-studio-keep/50 bg-studio-keep/10 p-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-400" />
                <div>
                  <p className="text-xs font-semibold text-studio-text">MP4 Ready ({mbSize} MB)</p>
                  <p className="font-mono text-[10px] text-studio-secondary">{exp.elapsedSec.toFixed(1)}s @ {exp.fps} fps</p>
                </div>
              </div>
              <a href={exp.downloadUrl} download={`${slug}-1080p.mp4`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-studio-accent text-white text-xs font-medium">
                <Download className="w-3.5 h-3.5" />
                Save MP4
              </a>
            </div>
          )}

          <div className="pt-2 border-t border-studio-border space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-studio-muted">0-Credit Pro Sidecar Exports</p>
            <div className="grid grid-cols-3 gap-1.5">
              <button onClick={handleXmlExport} className="flex flex-col items-center gap-1 p-2 rounded bg-studio-canvas hover:bg-studio-card border border-studio-border text-[11px] text-studio-text">
                <FileCode2 className="w-4 h-4 text-studio-accent" />
                <span>Premiere XML</span>
              </button>
              <button onClick={handleSrtExport} className="flex flex-col items-center gap-1 p-2 rounded bg-studio-canvas hover:bg-studio-card border border-studio-border text-[11px] text-studio-text">
                <FileText className="w-4 h-4 text-studio-accent" />
                <span>Hinglish SRT</span>
              </button>
              <button onClick={handleJsonExport} className="flex flex-col items-center gap-1 p-2 rounded bg-studio-canvas hover:bg-studio-card border border-studio-border text-[11px] text-studio-text">
                <FileJson className="w-4 h-4 text-studio-accent" />
                <span>Project JSON</span>
              </button>
            </div>
          </div>

          <div className="rounded border border-studio-border bg-studio-card p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-studio-text">
              <ShieldCheck className="w-3.5 h-3.5 text-studio-accent shrink-0" />
              <span>₹199 / $5 One-Time Starter Pass (All Inclusive, No Auto-Renew)</span>
            </div>
            <p className="text-[10px] text-studio-secondary">
              Includes ₹149 / $3 Vault Pause option · Failed AI = 0 Credit Charge.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
