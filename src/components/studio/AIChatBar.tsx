"use client";

import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { useStyleDNAStore } from "@/stores/useStyleDNAStore";
import { requestAIEdit } from "@/engine/aiEditClient";
import type { AIProviderMode } from "@/types/studio";

const QUICK_CHIPS = [
  "Remove all zooms",
  "Tighten long pauses",
  "Cut first 2s intro",
  "Add 2 B-Roll slots",
];

export function AIChatBar() {
  const [cmd, setCmd] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const source = useTimelineStore((s) => s.source);
  const segments = useTimelineStore((s) => s.segments);
  const words = useTimelineStore((s) => s.words);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const applyAIEdl = useTimelineStore((s) => s.applyAIEdl);
  const presetId = useStyleStore((s) => s.presetId);
  const dna = useStyleDNAStore((s) => s.dna);

  const runCommand = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const provider = (localStorage.getItem("cutframe_ai_provider") as AIProviderMode) || "gemini-flash";
      const geminiKey = localStorage.getItem("cutframe_gemini_key") || undefined;
      const groqKey = localStorage.getItem("cutframe_groq_key") || undefined;
      const localEndpoint = localStorage.getItem("cutframe_local_llm") || undefined;

      const edl = await requestAIEdit({
        provider, geminiKey, groqKey, localEndpoint,
        duration: source.duration, presetId,
        segments, words, brollSlots, styleDNA: dna,
        editCommand: clean,
      });
      applyAIEdl(edl);
      setCmd("");
      setMsg("AI edit applied (tap Undo to revert)");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "AI chat edit failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-studio-panel border-t border-studio-border px-2.5 py-1.5 space-y-1.5 shrink-0">
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={busy}
            onClick={() => runCommand(chip)}
            className="text-[10px] px-2 py-0.5 rounded-full border border-studio-border bg-studio-canvas text-studio-secondary hover:text-studio-text shrink-0"
          >
            {chip}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void runCommand(cmd); }}
        className="flex items-center gap-1.5"
      >
        <Sparkles className="w-3.5 h-3.5 text-studio-accent shrink-0" />
        <input
          type="text"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="AI ko bolo: e.g. 'Shuru ke 2s cut karo' ya 'Zoom hatao'..."
          className="flex-1 min-w-0 bg-studio-canvas border border-studio-border rounded px-2.5 py-1 text-xs text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent"
        />
        <button
          type="submit"
          disabled={busy || !cmd.trim()}
          className="inline-flex items-center justify-center px-2.5 py-1 rounded bg-studio-accent hover:bg-studio-accentHover disabled:opacity-40 text-white text-xs shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </form>

      {msg && (
        <div className="flex items-center justify-between text-[10px] font-mono text-studio-secondary">
          <span className="truncate">{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="ml-2 text-studio-muted">✕</button>
        </div>
      )}
    </div>
  );
}
