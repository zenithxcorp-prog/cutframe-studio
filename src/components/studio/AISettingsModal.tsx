"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, KeyRound, ShieldCheck, Sparkles, X } from "lucide-react";
import { computeQCScorecard } from "@/engine/qcScorecard";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import type { AIProviderMode } from "@/types/studio";

interface Props {
  open: boolean;
  onClose: () => void;
  provider: AIProviderMode;
  setProvider: (p: AIProviderMode) => void;
  geminiKey: string;
  setGeminiKey: (k: string) => void;
  localEndpoint: string;
  setLocalEndpoint: (url: string) => void;
}

export function AISettingsModal({
  open, onClose, provider, setProvider, geminiKey, setGeminiKey, localEndpoint, setLocalEndpoint,
}: Props) {
  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const presetId = useStyleStore((s) => s.presetId);
  const captions = useStyleStore((s) => s.captions);
  const safeZone = useStyleStore((s) => s.safeZone);
  const audio = useStyleStore((s) => s.audio);
  const [groqKey, setGroqKey] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!open) return;
    try { setGroqKey(localStorage.getItem("cutframe_groq_key") || ""); } catch {}
  }, [open]);

  useEffect(() => {
    if (!savedNotice) return;
    const t = setTimeout(() => setSavedNotice(false), 1800);
    return () => clearTimeout(t);
  }, [savedNotice]);

  if (!open) return null;
  const qc = computeQCScorecard({ segments, words, brollSlots, presetId, captions, safeZone, audio });

  const handleSave = () => {
    try {
      localStorage.setItem("cutframe_ai_provider", provider);
      localStorage.setItem("cutframe_gemini_key", geminiKey.trim());
      localStorage.setItem("cutframe_groq_key", groqKey.trim());
      localStorage.setItem("cutframe_local_llm", localEndpoint.trim());
    } catch {}
    setSavedNotice(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
      <div className="w-full max-w-md rounded-lg bg-studio-panel border border-studio-border p-4 space-y-3.5 text-studio-text max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-studio-border pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-studio-accent" />
            <h2 className="text-sm font-semibold">AI Brain &amp; Forensic QC</h2>
          </div>
          <button onClick={onClose} className="p-1 text-studio-muted hover:text-studio-text"><X className="w-4 h-4" /></button>
        </div>

        <div className="rounded bg-studio-card border border-studio-border p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-studio-secondary">Forensic QA Score</span>
            <span className={`font-mono text-sm font-semibold ${qc.total >= 85 ? "text-green-400" : "text-amber-400"}`}>{qc.total} / 100</span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-studio-muted">
            <span>Visual Load: {qc.visualLoadScore} / 0.75</span>
            <span>{qc.overEdited ? "Over-Edited" : "Balanced"}</span>
          </div>
          {qc.alerts.length > 0 && (
            <ul className="text-[11px] text-amber-400 space-y-0.5 pt-1 border-t border-studio-border">
              {qc.alerts.map((a, i) => <li key={i}>• {a}</li>)}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setProvider("gemini-flash")} className={`p-2 rounded border text-left ${provider === "gemini-flash" ? "bg-studio-card border-studio-accent" : "bg-studio-canvas border-studio-border"}`}>
            <div className="flex items-center gap-1.5 text-xs font-medium"><Sparkles className="w-3.5 h-3.5 text-studio-accent" /><span>Gemini 2.5 Flash</span></div>
            <p className="text-[10px] text-studio-muted">Audio-Only Cloud</p>
          </button>
          <button onClick={() => setProvider("local-termux")} className={`p-2 rounded border text-left ${provider === "local-termux" ? "bg-studio-card border-studio-accent" : "bg-studio-canvas border-studio-border"}`}>
            <div className="flex items-center gap-1.5 text-xs font-medium"><Cpu className="w-3.5 h-3.5 text-studio-accent" /><span>Local Termux LLM</span></div>
            <p className="text-[10px] text-studio-muted">127.0.0.1:8080</p>
          </button>
        </div>

        {provider === "gemini-flash" ? (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className="text-xs text-studio-secondary flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5" /><span>Gemini API Key (required if not on Vercel)</span></label>
              <input type="password" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="AIzaSy..." className="w-full bg-studio-canvas border border-studio-border rounded px-2.5 py-1.5 text-xs font-mono text-studio-text" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-studio-secondary flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5 text-green-400" /><span>Optional Groq Key (100% Exact Word Timestamps)</span></label>
              <input type="password" value={groqKey} onChange={(e) => setGroqKey(e.target.value)} placeholder="gsk_... (optional, free at console.groq.com)" className="w-full bg-studio-canvas border border-studio-border rounded px-2.5 py-1.5 text-xs font-mono text-studio-text" />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-xs text-studio-secondary block">Local llama.cpp Endpoint</label>
            <input type="text" value={localEndpoint} onChange={(e) => setLocalEndpoint(e.target.value)} className="w-full bg-studio-canvas border border-studio-border rounded px-2.5 py-1.5 text-xs font-mono text-studio-text" />
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-studio-border">
          <span className="text-[11px] text-studio-muted">Failed AI = 0 Credit Charge</span>
          <button onClick={handleSave} className="inline-flex items-center gap-1.5 bg-studio-accent hover:bg-studio-accentHover text-white text-xs font-medium px-3 py-1.5 rounded">
            {savedNotice && <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{savedNotice ? "Saved" : "Save Settings"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
