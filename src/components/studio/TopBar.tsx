"use client";

import { useRef } from "react";
import Link from "next/link";
import { useStore } from "zustand";
import { Columns2, Download, Film, Redo2, RotateCcw, Undo2, Upload } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { useUIStore } from "@/stores/useUIStore";

export function TopBar() {
  const fileInputRef = useRef(null as HTMLInputElement | null);
  const projectTitle = useTimelineStore((s) => s.projectTitle);
  const source = useTimelineStore((s) => s.source);
  const loadLocalVideo = useTimelineStore((s) => s.loadLocalVideo);
  const resetToSandbox = useTimelineStore((s) => s.resetToSandbox);
  const pastCount = useStore(useTimelineStore.temporal, (s) => s.pastStates.length);
  const futureCount = useStore(useTimelineStore.temporal, (s) => s.futureStates.length);

  const setDuration = usePlaybackStore((s) => s.setDuration);
  const seekTo = usePlaybackStore((s) => s.seekTo);
  const setPlaying = usePlaybackStore((s) => s.setPlaying);

  const workspaceMode = useUIStore((s) => s.workspaceMode);
  const setWorkspaceMode = useUIStore((s) => s.setWorkspaceMode);
  const splitWipeEnabled = useUIStore((s) => s.splitWipeEnabled);
  const toggleSplitWipe = useUIStore((s) => s.toggleSplitWipe);
  const setExportModalOpen = useUIStore((s) => s.setExportModalOpen);

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (source.objectUrl) URL.revokeObjectURL(source.objectUrl);
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = url;
    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 15;
      const w = probe.videoWidth || 1080;
      const h = probe.videoHeight || 1920;
      setPlaying(false);
      loadLocalVideo(file.name, url, dur, w, h);
      setDuration(dur);
      seekTo(0);
    };
    e.target.value = "";
  };

  const handleResetSandbox = () => {
    if (source.objectUrl) URL.revokeObjectURL(source.objectUrl);
    setPlaying(false);
    resetToSandbox();
    setDuration(22.0);
    seekTo(0.8);
  };

  return (
    <header className="h-12 shrink-0 bg-studio-panel border-b border-studio-border px-2.5 sm:px-3 flex items-center justify-between gap-1.5 select-none">
      <div className="flex items-center gap-2 min-w-0">
        <Link href="/" className="flex items-center gap-1.5 shrink-0">
          <span className="w-6 h-6 rounded bg-studio-accent flex items-center justify-center">
            <Film className="w-3.5 h-3.5 text-white" />
          </span>
          <span className="text-sm font-semibold tracking-tight hidden sm:inline">CutFrame</span>
        </Link>
        <span className="text-xs text-studio-secondary truncate max-w-[90px] sm:max-w-[180px] hidden md:inline">
          {projectTitle}
        </span>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          onChange={handleLocalFile}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-studio-card hover:bg-studio-hover border border-studio-accent/70 text-studio-text px-2.5 py-1.5 rounded transition-colors shrink-0"
          title="Load local video — 100% in browser, zero upload"
        >
          <Upload className="w-3.5 h-3.5 text-studio-accent" />
          <span>Upload MP4</span>
        </button>

        {source.mode === "local-file" && (
          <button
            onClick={handleResetSandbox}
            className="inline-flex items-center gap-1 text-[11px] text-studio-secondary hover:text-studio-text px-2 py-1.5 rounded border border-studio-border shrink-0"
            title="Return to Sandbox Demo"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Demo</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden lg:flex items-center bg-studio-canvas border border-studio-border rounded p-0.5 text-xs">
          <button
            onClick={() => setWorkspaceMode("smart")}
            className={`px-2.5 py-0.5 rounded ${workspaceMode === "smart" ? "bg-studio-card text-studio-text font-medium" : "text-studio-muted"}`}
          >
            Smart
          </button>
          <button
            onClick={() => setWorkspaceMode("pro")}
            className={`px-2.5 py-0.5 rounded ${workspaceMode === "pro" ? "bg-studio-card text-studio-text font-medium" : "text-studio-muted"}`}
          >
            Pro
          </button>
        </div>

        <div className="flex items-center border border-studio-border rounded bg-studio-canvas">
          <button
            onClick={() => useTimelineStore.temporal.getState().undo()}
            disabled={pastCount === 0}
            className="p-1.5 text-studio-secondary hover:text-studio-text disabled:opacity-30"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => useTimelineStore.temporal.getState().redo()}
            disabled={futureCount === 0}
            className="p-1.5 text-studio-secondary hover:text-studio-text disabled:opacity-30 border-l border-studio-border"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={toggleSplitWipe}
          className={`inline-flex items-center gap-1 text-xs px-2 py-1.5 rounded border ${
            splitWipeEnabled ? "bg-studio-card border-studio-accent text-studio-text" : "bg-studio-canvas border-studio-border text-studio-secondary"
          }`}
          title="Raw vs AI Split-Wipe"
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Compare</span>
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-studio-accent hover:bg-studio-accentHover text-white px-2.5 sm:px-3 py-1.5 rounded"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>
    </header>
  );
}
