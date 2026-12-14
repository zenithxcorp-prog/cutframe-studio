"use client";

import { Check } from "lucide-react";
import { useStyleStore } from "@/stores/useStyleStore";
import type { StylePresetId } from "@/types/studio";

const PRESETS: {
  id: StylePresetId;
  name: string;
  tag: string;
  desc: string;
  sample: string;
}[] = [
  {
    id: "hormozi-punch",
    name: "Hormozi 2.0 Punch",
    tag: "2-4 words · 110ms pop",
    desc: "ALL CAPS bold stroke, single-word highlight, full eye-line punch-in zooms.",
    sample: "SIRF ₹500 MEIN",
  },
  {
    id: "clean-storytelling",
    name: "Clean Storytelling",
    tag: "Hook-only · Calm zoom",
    desc: "Minimal text on hook & key points, subtle dark pill, gentle 50% push-in.",
    sample: "Dekho kyun Premiere...",
  },
  {
    id: "premium-minimal",
    name: "Premium Minimal",
    tag: "Sentence case · Soft shadow",
    desc: "Editorial clean typography with soft drop shadow and zero hard outline.",
    sample: "Browser mein 60fps",
  },
];

export function StylePresetTab() {
  const presetId = useStyleStore((s) => s.presetId);
  const setPreset = useStyleStore((s) => s.setPreset);

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-studio-text">Look & Pacing Preset</h3>
        <p className="text-[11px] text-studio-muted">
          Instant switch across live 60fps preview and 1080p MP4 export.
        </p>
      </div>

      <div className="space-y-2">
        {PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setPreset(p.id)}
              className={`w-full text-left rounded-md border p-3 transition-colors ${
                active
                  ? "border-studio-accent bg-studio-card"
                  : "border-studio-border bg-studio-canvas/60 hover:bg-studio-card/70"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-studio-text">{p.name}</span>
                {active ? (
                  <span className="w-4 h-4 rounded-full bg-studio-accent flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-white" />
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-studio-muted">{p.tag}</span>
                )}
              </div>
              <p className="text-[11px] text-studio-secondary leading-snug mb-2">{p.desc}</p>
              <div className="rounded bg-studio-canvas border border-studio-border px-2.5 py-1.5 text-center">
                <span
                  className={
                    p.id === "hormozi-punch"
                      ? "text-xs font-extrabold tracking-wide text-yellow-400"
                      : p.id === "premium-minimal"
                        ? "text-xs font-medium text-studio-text"
                        : "text-xs font-semibold text-blue-300"
                  }
                >
                  {p.sample}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-md border border-studio-border bg-studio-canvas/70 p-2.5 text-[11px] text-studio-secondary space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-studio-muted">Eye-Line Zoom Lock</span>
          <span className="font-mono text-green-400">ACTIVE (32%)</span>
        </div>
        <p className="text-[10px] text-studio-muted">
          Automatically shifts vertical framing on 112%–118% punch-ins so forehead is never cropped.
        </p>
      </div>
    </div>
  );
}
