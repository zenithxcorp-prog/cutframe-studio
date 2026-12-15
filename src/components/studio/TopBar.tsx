"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "zustand";
import { Columns2, Download, Film, Loader2, Redo2, RotateCcw, Settings2, Undo2, Upload, Wand2 } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { useStyleDNAStore } from "@/stores/useStyleDNAStore";
import { useUIStore } from "@/stores/useUIStore";
import { requestAIEdit, scanLocalVideoAudio } from "@/engine/aiEditClient";
import { AISettingsModal } from "@/components/studio/AISettingsModal";
import type { AIProviderMode } from "@/types/studio";

export function TopBar() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cachedWavRef = useRef<string | null>(null);

  const source = useTimelineStore((s) => s.source);
  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const loadLocalVideo = useTimelineStore((s) => s.loadLocalVideo);
  const setAnalyzedSegments = useTimelineStore((s) => s.setAnalyzedSegments);
  const applyAIEdl = useTimelineStore((s) => s.applyAIEdl);
  const resetToSandbox = useTimelineStore((s) => s.resetToSandbox);
  const pastCount = useStore(useTimelineStore.temporal, (s) => s.pastStates.length);
  const futureCount = useStore(useTimelineStore.temporal, (s) => s.futureStates.length);

  const presetId = useStyleStore((s) => s.presetId);
  const dna = useStyleDNAStore((s) => s.dna);
  const setDuration = usePlaybackStore((s) => s.setDuration);
  const seekTo = usePlaybackStore((s) => s.seekTo);
  const setPlaying = usePlaybackStore((s) => s.setPlaying);

  const workspaceMode = useUIStore((s) => s.workspaceMode);
  const setWorkspaceMode = useUIStore((s) => s.setWorkspaceMode);
  const splitWipeEnabled = useUIStore((s) => s.splitWipeEnabled);
  const toggleSplitWipe = useUIStore((s) => s.toggleSplitWipe);
  const setExportModalOpen = useUIStore((s) => s.setExportModalOpen);

  const [aiBusy, setAiBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState<AIProviderMode>("gemini-flash");
  const [geminiKey, setGeminiKey] = useState("");
  const [localEndpoint, setLocalEndpoint] = useState("http://127.0.0.1:8080/v1/chat/completions");

  useEffect(() => {
    try {
      const p = localStorage.getItem("cutframe_ai_provider") as AIProviderMode | null;
      const k = localStorage.getItem("cutframe_gemini_key");
      const l = localStorage.getItem("cutframe_local_llm");
      if (p === "gemini-flash" || p === "local-termux") setProvider(p);
      if (k) setGeminiKey(k);
      if (l) setLocalEndpoint(l);
    } catch {}
  }, []);

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (source.objectUrl) URL.revokeObjectURL(source.objectUrl);
    cachedWavRef.current = null;
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = url;
    probe.onloadedmetadata = async () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 15;
      const w = probe.videoWidth || 1080;
      const h = probe.videoHeight || 1920;
      setPlaying(false);
      loadLocalVideo(file.name, url, dur, w, h);
      setDuration(dur);
      seekTo(0);
      setAiBusy(true);
      setStatusMsg("Scanning audio & auto-cutting silences...");
      try {
        const scan = await scanLocalVideoAudio(url, dur, presetId);
        cachedWavRef.current = scan.wavBase64;
        setAnalyzedSegments(scan.segments);
        const cutCount = scan.segments.filter((s) => s.status === "cut").length;
        setStatusMsg(`Auto-cut ${cutCount} silences (${(scan.wavBytes / 1024).toFixed(0)} KB audio ready) — tap AI Edit`);
      } catch {
        setStatusMsg("Video loaded (audio scan skipped)");
      } finally {
        setAiBusy(false);
      }
    };
    e.target.value = "";
  };

  const handleAutoEditAI = async () => {
    if (source.mode !== "local-file" || !source.objectUrl) {
      setStatusMsg("Upload an MP4 first to run AI Auto-Edit");
      return;
    }
    setAiBusy(true);
    setStatusMsg(provider === "local-termux" ? "Running Local Termux LLM..." : "AI editing cuts, captions & B-Roll...");
    try {
      let wav = cachedWavRef.current ?? undefined;
      if (!wav && provider === "gemini-flash") {
        const scan = await scanLocalVideoAudio(source.objectUrl, source.duration, presetId);
        wav = scan.wavBase64;
        cachedWavRef.current = wav;
      }
      const groqKey = typeof window !== "undefined" ? localStorage.getItem("cutframe_groq_key") || undefined : undefined;
      const edl = await requestAIEdit({
        provider, geminiKey: geminiKey || undefined, groqKey, localEndpoint,
        wavBase64: wav, duration: source.duration, presetId,
        segments, words, brollSlots, styleDNA: dna,
      });
      applyAIEdl(edl);
      setStatusMsg(`AI Done: ${edl.words.length} captions, ${edl.brollSlots.length} B-Roll slots`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "AI Edit failed (0 credits charged)");
    } finally {
      setAiBusy(false);
    }
  };

  const handleResetSandbox = () => {
    if (source.objectUrl) URL.revokeObjectURL(source.objectUrl);
    cachedWavRef.current = null;
    setPlaying(false);
    resetToSandbox();
    setDuration(22.0);
    seekTo(0.8);
    setStatusMsg(null);
  };

  return (
    <>
      <header className="h-12 shrink-0 bg-studio-panel border-b border-studio-border px-2 sm:px-3 flex items-center justify-between gap-1.5 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <Link href="/" className="flex items-center gap-1.5 shrink-0">
            <span className="w-6 h-6 rounded bg-studio-accent flex items-center justify-center"><Film className="w-3.5 h-3.5 text-white" /></span>
            <span className="text-sm font-semibold tracking-tight hidden md:inline">CutFrame</span>
          </Link>

          <input ref={fileInputRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/*" onChange={handleLocalFile} className="hidden" />
          <button onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1 text-xs font-medium bg-studio-card hover:bg-studio-hover border border-studio-accent/70 text-studio-text px-2 py-1.5 rounded shrink-0">
            <Upload className="w-3.5 h-3.5 text-studio-accent" />
            <span>Upload</span>
          </button>

          <button onClick={handleAutoEditAI} disabled={aiBusy} className="inline-flex items-center gap-1 text-xs font-medium bg-studio-accent hover:bg-studio-accentHover disabled:opacity-50 text-white px-2 py-1.5 rounded shrink-0">
            {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
            <span>AI Edit</span>
          </button>

          {source.mode === "local-file" && (
            <button onClick={handleResetSandbox} className="p-1.5 text-studio-secondary hover:text-studio-text rounded border border-studio-border" title="Reset Demo">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="hidden lg:flex items-center bg-studio-canvas border border-studio-border rounded p-0.5 text-xs">
            <button onClick={() => setWorkspaceMode("smart")} className={`px-2 py-0.5 rounded ${workspaceMode === "smart" ? "bg-studio-card text-studio-text" : "text-studio-muted"}`}>Smart</button>
            <button onClick={() => setWorkspaceMode("pro")} className={`px-2 py-0.5 rounded ${workspaceMode === "pro" ? "bg-studio-card text-studio-text" : "text-studio-muted"}`}>Pro</button>
          </div>
          <div className="hidden sm:flex items-center border border-studio-border rounded bg-studio-canvas">
            <button onClick={() => useTimelineStore.temporal.getState().undo()} disabled={pastCount === 0} className="p-1.5 text-studio-secondary disabled:opacity-30"><Undo2 className="w-3.5 h-3.5" /></button>
            <button onClick={() => useTimelineStore.temporal.getState().redo()} disabled={futureCount === 0} className="p-1.5 text-studio-secondary disabled:opacity-30 border-l border-studio-border"><Redo2 className="w-3.5 h-3.5" /></button>
          </div>
          <button onClick={toggleSplitWipe} className={`p-1.5 rounded border ${splitWipeEnabled ? "bg-studio-card border-studio-accent text-studio-text" : "bg-studio-canvas border-studio-border text-studio-secondary"}`} title="Raw vs AI Wipe"><Columns2 className="w-3.5 h-3.5" /></button>
          <button onClick={() => setSettingsOpen(true)} className="p-1.5 rounded border bg-studio-canvas border-studio-border text-studio-secondary hover:text-studio-text" title="AI Settings & QC"><Settings2 className="w-3.5 h-3.5" /></button>
          <button onClick={() => setExportModalOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium bg-studio-card hover:bg-studio-hover border border-studio-border text-studio-text px-2 py-1.5 rounded">
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="bg-studio-card border-b border-studio-border px-3 py-1 flex items-center justify-between text-[11px] font-mono text-studio-secondary">
          <span className="truncate">{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-studio-muted hover:text-studio-text ml-2">✕</button>
        </div>
      )}

      <AISettingsModal
        open={settingsOpen} onClose={() => setSettingsOpen(false)}
        provider={provider} setProvider={setProvider}
        geminiKey={geminiKey} setGeminiKey={setGeminiKey}
        localEndpoint={localEndpoint} setLocalEndpoint={setLocalEndpoint}
      />
    </>
  );
}
