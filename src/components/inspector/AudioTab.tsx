"use client";

import { Sliders, Volume2, VolumeX } from "lucide-react";
import { useStyleStore } from "@/stores/useStyleStore";

const CHAIN_STAGES = [
  { label: "High-Pass Filter", spec: "85 Hz" },
  { label: "Mud Cut EQ", spec: "-3 dB @ 280 Hz" },
  { label: "Voice Presence", spec: "+2 dB @ 3.2 kHz" },
  { label: "Dynamics Comp", spec: "3.5:1 @ -18 dB" },
  { label: "Brickwall Limiter", spec: "-1.0 dBTP" },
];

export function AudioTab() {
  const audio = useStyleStore((s) => s.audio);
  const updateAudio = useStyleStore((s) => s.updateAudio);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-md border border-studio-border bg-studio-card p-3">
        <div>
          <p className="text-xs font-semibold text-studio-text">Browser Pro Voice Chain</p>
          <p className="text-[11px] text-studio-muted">Real-time Web Audio API mastering</p>
        </div>
        <button
          onClick={() => updateAudio({ proVoiceChain: !audio.proVoiceChain })}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            audio.proVoiceChain
              ? "bg-studio-accent text-white"
              : "bg-studio-canvas border border-studio-border text-studio-muted"
          }`}
        >
          {audio.proVoiceChain ? "ACTIVE" : "BYPASS"}
        </button>
      </div>

      <div className="rounded-md border border-studio-border bg-studio-canvas/70 p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-studio-secondary">
          <Sliders className="w-3.5 h-3.5" />
          <span>DSP Signal Chain</span>
        </div>
        <div className="space-y-1.5">
          {CHAIN_STAGES.map((stage) => (
            <div
              key={stage.label}
              className="flex items-center justify-between text-[11px] py-1 border-b border-studio-border/50 last:border-b-0"
            >
              <span className={audio.proVoiceChain ? "text-studio-text" : "text-studio-muted"}>
                {stage.label}
              </span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  audio.proVoiceChain ? "text-green-400" : "text-studio-muted"
                }`}
              >
                {audio.proVoiceChain ? stage.spec : "OFF"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-studio-border bg-studio-canvas/70 p-3 space-y-3">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-studio-secondary">BGM Auto-Ducking</span>
            <span className="font-mono tabular-nums text-studio-text">{audio.bgmDuckingPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={audio.bgmDuckingPct}
            onChange={(e) => updateAudio({ bgmDuckingPct: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-studio-secondary">Master Output</span>
            <button
              onClick={() => updateAudio({ muted: !audio.muted })}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-studio-text hover:text-studio-accent"
            >
              {audio.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{audio.muted ? "MUTED" : `${Math.round(audio.masterVolume * 100)}%`}</span>
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(audio.masterVolume * 100)}
            onChange={(e) => updateAudio({ masterVolume: Number(e.target.value) / 100, muted: false })}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
}
