"use client";

import { useEffect } from "react";
import { TopBar } from "@/components/studio/TopBar";
import { TranscriptPanel } from "@/components/studio/TranscriptPanel";
import { CanvasStage } from "@/components/studio/CanvasStage";
import { InspectorPanel } from "@/components/inspector/InspectorPanel";
import { TimelineDock } from "@/components/timeline/TimelineDock";
import { AIChatBar } from "@/components/studio/AIChatBar";
import { StylePresetTab } from "@/components/inspector/StylePresetTab";
import { CaptionsTab } from "@/components/inspector/CaptionsTab";
import { BRollTab } from "@/components/inspector/BRollTab";
import { AudioTab } from "@/components/inspector/AudioTab";
import { playbackRef, usePlaybackStore } from "@/stores/usePlaybackStore";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleDNAStore } from "@/stores/useStyleDNAStore";
import { useUIStore } from "@/stores/useUIStore";
import type { MobileTab } from "@/types/studio";

const MOBILE_TABS: { id: MobileTab; label: string }[] = [
  { id: "transcript", label: "AI & Text" },
  { id: "style", label: "Style" },
  { id: "captions", label: "Captions" },
  { id: "broll", label: "B-Roll" },
  { id: "export", label: "Export" },
];

export function StudioWorkspace() {
  const mobileTab = useUIStore((s) => s.mobileTab);
  const setMobileTab = useUIStore((s) => s.setMobileTab);
  const setExportModalOpen = useUIStore((s) => s.setExportModalOpen);

  useEffect(() => {
    useStyleDNAStore.getState().hydrate();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) useTimelineStore.temporal.getState().redo();
        else useTimelineStore.temporal.getState().undo();
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        useUIStore.getState().toggleWorkspaceMode();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === " " || key === "k") { e.preventDefault(); usePlaybackStore.getState().togglePlay(); }
      else if (key === "j") { e.preventDefault(); usePlaybackStore.getState().seekTo(playbackRef.currentTime - 2); }
      else if (key === "l") { e.preventDefault(); usePlaybackStore.getState().seekTo(playbackRef.currentTime + 2); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-studio-canvas text-studio-text">
      <TopBar />

      {/* Desktop Studio (>=1024px) */}
      <div className="hidden lg:flex flex-1 min-h-0 flex-col">
        <div className="flex-1 min-h-0 flex">
          <div className="w-[28%] h-full min-w-0"><TranscriptPanel /></div>
          <div className="w-[44%] h-full min-w-0"><CanvasStage /></div>
          <div className="w-[28%] h-full min-w-0"><InspectorPanel /></div>
        </div>
        <AIChatBar />
        <TimelineDock />
      </div>

      {/* Mobile & Tablet (<1024px): Preview + Always-Visible CapCut Timeline + AI Chat & Tabs */}
      <div className="flex lg:hidden flex-1 min-h-0 flex-col">
        <div className="h-[36%] min-h-[200px] shrink-0 border-b border-studio-border">
          <CanvasStage />
        </div>

        <TimelineDock compact />

        <div className="flex-1 min-h-0 overflow-y-auto bg-studio-panel flex flex-col">
          {mobileTab === "transcript" && (
            <>
              <AIChatBar />
              <div className="flex-1 min-h-0"><TranscriptPanel /></div>
            </>
          )}
          {mobileTab === "style" && <div className="p-3"><StylePresetTab /></div>}
          {mobileTab === "captions" && <div className="p-3"><CaptionsTab /></div>}
          {mobileTab === "broll" && <div className="p-3"><BRollTab /></div>}
          {mobileTab === "export" && (
            <div className="p-3 space-y-4">
              <AudioTab />
              <button
                onClick={() => setExportModalOpen(true)}
                className="w-full py-2.5 rounded-md bg-studio-accent hover:bg-studio-accentHover text-white text-sm font-medium"
              >
                Export 1080p MP4 Locally
              </button>
            </div>
          )}
        </div>

        <nav className="h-12 shrink-0 bg-studio-canvas border-t border-studio-border grid grid-cols-5">
          {MOBILE_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setMobileTab(t.id)}
              className={`text-[11px] font-medium transition-colors border-t-2 ${
                mobileTab === t.id
                  ? "border-studio-accent text-studio-text bg-studio-panel"
                  : "border-transparent text-studio-muted"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
