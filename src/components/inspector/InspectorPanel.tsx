"use client";

import { useUIStore } from "@/stores/useUIStore";
import { StylePresetTab } from "@/components/inspector/StylePresetTab";
import { CaptionsTab } from "@/components/inspector/CaptionsTab";
import { BRollTab } from "@/components/inspector/BRollTab";
import { AudioTab } from "@/components/inspector/AudioTab";
import type { InspectorTab } from "@/types/studio";

const TABS: { id: InspectorTab; label: string }[] = [
  { id: "style", label: "Style" },
  { id: "captions", label: "Captions" },
  { id: "broll", label: "B-Roll" },
  { id: "audio", label: "Audio" },
];

export function InspectorPanel() {
  const activeTab = useUIStore((s) => s.inspectorTab);
  const setTab = useUIStore((s) => s.setInspectorTab);

  return (
    <aside className="h-full flex flex-col bg-studio-panel border-l border-studio-border overflow-hidden">
      <div className="grid grid-cols-4 border-b border-studio-border bg-studio-canvas/60 shrink-0">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`py-2.5 text-xs font-medium border-b-2 transition-colors ${
              activeTab === t.id
                ? "border-studio-accent text-studio-text bg-studio-panel"
                : "border-transparent text-studio-muted hover:text-studio-secondary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "style" && <StylePresetTab />}
        {activeTab === "captions" && <CaptionsTab />}
        {activeTab === "broll" && <BRollTab />}
        {activeTab === "audio" && <AudioTab />}
      </div>
    </aside>
  );
}
