import { ARCHETYPE_PRESETS } from "@/data/archetypePresets";
import type { AdaptiveStyleDNA, StylePresetId } from "@/types/studio";

export interface GroqWord {
  word: string;
  start: number;
  end: number;
}

export function buildDirectorSystemPrompt(
  presetId: StylePresetId,
  duration: number,
  dna?: AdaptiveStyleDNA
): string {
  const preset = ARCHETYPE_PRESETS[presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
  const dict = dna?.spellingDictionary ? JSON.stringify(dna.spellingDictionary) : "{}";
  return [
    "You are CutFrame Studio's Principal Talking-Head Video Editor.",
    "Priority: (1) Meaning > (2) Speech clarity/consonants > (3) Emotional/comedic timing > (4) Story > (5) Pacing > (6) Visuals > (7) Effects.",
    `Archetype: ${preset.name}. Rules: ${preset.promptRules}. Video duration: ${duration.toFixed(2)}s.`,
    `User Hinglish Dictionary: ${dict}.`,
    "Normalize Roman-Hinglish cleanly (nahi, kyun, hai, hain, hoon, zindagi, zyada; digits for ₹/numbers; never nhi/kyu/h).",
    "Return ONLY valid raw JSON (no markdown, no explanation) matching:",
    `{"segments":[{"id":"seg-1","start":0,"end":1.2,"status":"cut|kept","aiDiffType":"silence|bad-take|hook-moved","aiLabel":"Cut Silence 1.2s","zoomScale":1.0,"zoomType":"none|punch|smooth"}],"words":[{"id":"w-1","segmentId":"seg-2","text":"Raw","normalizedText":"Raw","start":1.2,"end":1.5,"confidence":0.95,"highlight":false}],"brollSlots":[{"id":"br-1","start":4.0,"end":7.0,"cueTitle":"Proof Visual","cueDescription":"Show supporting clip","fitMode":"${preset.defaultBRollFit}","visualJob":"PROVE"}]}`,
    "HARD RULES:",
    "- Segments MUST be strictly sorted, non-overlapping, and cover 0 to duration.",
    "- Preserve >=40ms before speech and >=160ms after speech so consonants are never clipped.",
    "- NEVER place two zoomScale > 1.02 segments back-to-back (alternate 1.0 -> 1.14 -> 1.0).",
    "- NEVER place B-roll in the first 3.0 seconds.",
    "- If user gives an Edit Command, modify ONLY what they asked while preserving all other words/segments.",
  ].join("\n");
}

export function parseJsonSafe(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  const slice = first >= 0 && last > first ? cleaned.slice(first, last + 1) : cleaned;
  return JSON.parse(slice);
}

export async function transcribeWithGroq(
  wavBase64: string,
  groqKey: string
): Promise<{ text: string; words: GroqWord[] } | null> {
  try {
    const bytes = new Uint8Array(Buffer.from(wavBase64, "base64"));
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: "audio/wav" }), "audio.wav");
    form.append("model", "whisper-large-v3-turbo");
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "word");
    form.append("prompt", "Roman Hinglish and English talking-head video. Clean Roman Hindi: nahi, kyun, hai, hain, hoon, aur, ₹500.");

    const res = await fetch("[https://api.groq.com/openai/v1/audio/transcriptions](https://api.groq.com/openai/v1/audio/transcriptions)", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const words: GroqWord[] = Array.isArray(data?.words)
      ? data.words.map((w: { word?: string; start?: number; end?: number }) => ({
          word: String(w.word ?? "").trim(),
          start: Number(w.start ?? 0),
          end: Number(w.end ?? 0),
        })).filter((w: GroqWord) => w.word.length > 0)
      : [];
    return { text: String(data?.text ?? ""), words };
  } catch {
    return null;
  }
}
