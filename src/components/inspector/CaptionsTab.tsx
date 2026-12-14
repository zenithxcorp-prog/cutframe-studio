"use client";

import { useStyleStore } from "@/stores/useStyleStore";
import { useTimelineStore } from "@/stores/useTimelineStore";

export function CaptionsTab() {
  const captions = useStyleStore((s) => s.captions);
  const safeZone = useStyleStore((s) => s.safeZone);
  const updateCaptions = useStyleStore((s) => s.updateCaptions);

  const words = useTimelineStore((s) => s.words);
  const updateWordText = useTimelineStore((s) => s.updateWordText);

  const flaggedWords = words.filter((w) => w.lowConfidence || w.text !== w.normalizedText).slice(0, 6);
  const isRightSafe = safeZone === "yt-shorts" || safeZone === "strict-ads";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-md border border-studio-border bg-studio-card p-2.5">
        <div>
          <p className="text-xs font-medium text-studio-text">Burned-In Captions</p>
          <p className="text-[11px] text-studio-muted">Same Canvas engine for live & MP4</p>
        </div>
        <button
          onClick={() => updateCaptions({ enabled: !captions.enabled })}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            captions.enabled
              ? "bg-studio-accent text-white"
              : "bg-studio-canvas border border-studio-border text-studio-muted"
          }`}
        >
          {captions.enabled ? "ON" : "OFF"}
        </button>
      </div>

      <div className="space-y-3 rounded-md border border-studio-border bg-studio-canvas/60 p-3">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-studio-secondary">Font Size</span>
            <span className="font-mono tabular-nums text-studio-text">{captions.fontSize}px</span>
          </div>
          <input
            type="range"
            min={32}
            max={76}
            value={captions.fontSize}
            onChange={(e) => updateCaptions({ fontSize: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-studio-secondary">Safe-Zone Y Position</span>
            <span className="font-mono tabular-nums text-studio-text">{captions.yPositionPct}%</span>
          </div>
          <input
            type="range"
            min={22}
            max={76}
            value={captions.yPositionPct}
            onChange={(e) => updateCaptions({ yPositionPct: Number(e.target.value) })}
            className="w-full"
          />
          <p className="text-[10px] font-mono text-studio-muted mt-1">
            Clamped 22%–76% · Center X: {isRightSafe ? "46.7% (Right-UI Safe)" : "50.0%"}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-md border border-studio-border bg-studio-card p-2.5">
        <div>
          <p className="text-xs font-medium text-studio-text">Roman-Hinglish Normalizer</p>
          <p className="text-[11px] text-studio-muted">nhi → nahi · kyu → kyun · 500rs → ₹500</p>
        </div>
        <button
          onClick={() => updateCaptions({ normalizeHinglish: !captions.normalizeHinglish })}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            captions.normalizeHinglish
              ? "bg-studio-keep text-white"
              : "bg-studio-canvas border border-studio-border text-studio-muted"
          }`}
        >
          {captions.normalizeHinglish ? "ON" : "OFF"}
        </button>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-studio-text">Quick Inline Word Fix</p>
        <div className="space-y-1.5">
          {flaggedWords.map((w) => (
            <div key={w.id} className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-studio-muted w-10 shrink-0">
                {w.start.toFixed(1)}s
              </span>
              <input
                type="text"
                value={captions.normalizeHinglish ? w.normalizedText : w.text}
                onChange={(e) => updateWordText(w.id, e.target.value)}
                className={`flex-1 bg-studio-canvas border rounded px-2 py-1 text-xs text-studio-text outline-none focus:border-studio-accent ${
                  w.lowConfidence ? "border-studio-warn/70" : "border-studio-border"
                }`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
