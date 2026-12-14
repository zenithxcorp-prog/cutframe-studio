"use client";

import { useEffect } from "react";
import { Brain, EyeOff, Shield } from "lucide-react";
import { ARCHETYPE_LIST } from "@/data/archetypePresets";
import { useStyleStore } from "@/stores/useStyleStore";
import { useStyleDNAStore } from "@/stores/useStyleDNAStore";
import type { AspectRatio, SafeZoneMode, StylePresetId } from "@/types/studio";

const RATIOS: AspectRatio[] = ["9:16", "16:9", "1:1"];
const SAFE_ZONES: { id: SafeZoneMode; label: string }[] = [
  { id: "yt-shorts", label: "YT Shorts" },
  { id: "ig-reels", label: "IG Reels" },
  { id: "strict-ads", label: "Strict Ads" },
  { id: "off", label: "Off" },
];

export function StylePresetTab() {
  const presetId = useStyleStore((s) => s.presetId);
  const aspectRatio = useStyleStore((s) => s.aspectRatio);
  const safeZone = useStyleStore((s) => s.safeZone);
  const setPreset = useStyleStore((s) => s.setPreset);
  const setAspectRatio = useStyleStore((s) => s.setAspectRatio);
  const setSafeZone = useStyleStore((s) => s.setSafeZone);

  const dna = useStyleDNAStore((s) => s.dna);
  const hydrate = useStyleDNAStore((s) => s.hydrate);
  const toggleIncognito = useStyleDNAStore((s) => s.toggleIncognito);
  const recordEditAction = useStyleDNAStore((s) => s.recordEditAction);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const handleSelectPreset = (id: StylePresetId) => {
    setPreset(id);
    recordEditAction({ type: "preset", preset: id });
  };

  const progressPct = Math.min(100, Math.round((dna.videosEdited / 5) * 100));

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-studio-card border border-studio-border p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-studio-text">
            <Brain className="w-3.5 h-3.5 text-studio-accent" />
            <span>Style Memory (Video {Math.min(5, dna.videosEdited)}/5)</span>
          </span>
          <button
            onClick={toggleIncognito}
            className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border ${
              dna.incognitoMode
                ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                : "bg-studio-canvas border-studio-border text-studio-muted"
            }`}
            title="Edit client video without changing personal Style DNA"
          >
            <EyeOff className="w-3 h-3" />
            <span>{dna.incognitoMode ? "Incognito ON" : "Learning"}</span>
          </button>
        </div>
        <div className="h-1.5 w-full rounded bg-studio-canvas overflow-hidden">
          <div className="h-full bg-studio-accent transition-all" style={{ width: `${Math.max(12, progressPct)}%` }} />
        </div>
        <div className="flex flex-wrap gap-1 pt-0.5">
          {dna.brandVault.map((b) => (
            <button
              key={b.name}
              onClick={() => handleSelectPreset(b.preset)}
              className="text-[10px] px-1.5 py-0.5 rounded bg-studio-canvas border border-studio-border text-studio-secondary hover:text-studio-text"
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-mono uppercase tracking-wider text-studio-muted">6 Talking-Head Archetypes</p>
        <div className="grid grid-cols-1 gap-1.5">
          {ARCHETYPE_LIST.map((p) => {
            const active = presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => handleSelectPreset(p.id)}
                className={`text-left p-2.5 rounded-md border transition-colors ${
                  active
                    ? "bg-studio-card border-studio-accent text-studio-text"
                    : "bg-studio-canvas border-studio-border text-studio-secondary hover:border-studio-muted"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{p.name}</span>
                  <span className="font-mono text-[10px] text-studio-muted">
                    {p.aslRangeSec[0]}-{p.aslRangeSec[1]}s ASL
                  </span>
                </div>
                <p className="text-[11px] text-studio-muted mt-0.5 leading-snug">{p.tagline}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-mono uppercase tracking-wider text-studio-muted">Aspect Ratio</p>
        <div className="grid grid-cols-3 gap-1.5">
          {RATIOS.map((r) => (
            <button
              key={r}
              onClick={() => setAspectRatio(r)}
              className={`py-1.5 rounded text-xs font-mono border ${
                aspectRatio === r ? "bg-studio-card border-studio-accent text-studio-text" : "bg-studio-canvas border-studio-border text-studio-secondary"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-mono uppercase tracking-wider text-studio-muted flex items-center gap-1">
          <Shield className="w-3 h-3" />
          <span>2026 Safe-Zone Overlay</span>
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {SAFE_ZONES.map((z) => (
            <button
              key={z.id}
              onClick={() => setSafeZone(z.id)}
              className={`py-1.5 rounded text-xs border ${
                safeZone === z.id ? "bg-studio-card border-studio-accent text-studio-text" : "bg-studio-canvas border-studio-border text-studio-secondary"
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
