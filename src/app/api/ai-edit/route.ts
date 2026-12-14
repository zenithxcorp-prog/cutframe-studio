import { NextRequest, NextResponse } from "next/server";
import { ARCHETYPE_PRESETS } from "@/data/archetypePresets";
import type { AdaptiveStyleDNA, AIProviderMode, StylePresetId, TimelineSegment } from "@/types/studio";

export const maxDuration = 60;

interface AIEditBody {
  provider?: AIProviderMode;
  wavBase64?: string;
  duration: number;
  presetId: StylePresetId;
  segments?: TimelineSegment[];
  styleDNA?: AdaptiveStyleDNA;
  editCommand?: string;
  localEndpoint?: string;
}

function buildSystemPrompt(presetId: StylePresetId, duration: number, dna?: AdaptiveStyleDNA): string {
  const preset = ARCHETYPE_PRESETS[presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
  const dict = dna?.spellingDictionary ? JSON.stringify(dna.spellingDictionary) : "{}";
  return [
    "You are CutFrame Studio's Principal Talking-Head Video Editor.",
    "8-Level Priority: (1) Meaning/chronology > (2) Intelligible speech > (3) Emotional/comedic timing > (4) Storytelling > (5) Pacing > (6) Visuals > (7) Effects > (8) QC.",
    `Active Archetype: ${preset.name} (${preset.promptRules}). Video duration: ${duration.toFixed(2)}s.`,
    `User Hinglish Dictionary: ${dict}. Normalize Roman-Hinglish (nahi, kyun, hai, hoon, zindagi, zyada; digits for ₹/numbers).`,
    "Return ONLY valid JSON matching this schema (no markdown fences):",
    `{"segments":[{"id":"seg-1","start":0,"end":1.2,"status":"cut|kept","aiDiffType":"silence|bad-take|hook-moved","aiLabel":"Cut Silence 1.2s","zoomScale":1.0,"zoomType":"none|punch|smooth"}],"words":[{"id":"w-1","segmentId":"seg-2","text":"Raw","normalizedText":"Raw","start":1.2,"end":1.5,"confidence":0.95,"highlight":false}],"brollSlots":[{"id":"br-1","start":4.0,"end":7.0,"cueTitle":"Proof Chart","cueDescription":"Show visual proof","fitMode":"${preset.defaultBRollFit}","visualJob":"PROVE"}]}`,
    "Rules: Never stack two zoomScale > 1.02 segments back-to-back. Never place B-roll in first 3.0s. Keep segments contiguous from 0 to duration.",
  ].join("\n");
}

function parseJsonSafe(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  return JSON.parse(cleaned);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AIEditBody;
    const provider: AIProviderMode = body.provider ?? "gemini-flash";
    const systemPrompt = buildSystemPrompt(body.presetId, body.duration || 15, body.styleDNA);

    if (provider === "local-termux") {
      const endpoint = body.localEndpoint || "[http://127.0.0.1:8080/v1/chat/completions](http://127.0.0.1:8080/v1/chat/completions)";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "local-llm",
            temperature: 0.2,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Refine this EDL. Command: "${body.editCommand || "Optimize pacing & captions"}". Current segments: ${JSON.stringify(body.segments ?? [])}`,
              },
            ],
          }),
        });
        if (!res.ok) throw new Error(`Local LLM HTTP ${res.status}`);
        const data = await res.json();
        const text: string = data?.choices?.[0]?.message?.content ?? "";
        return NextResponse.json({ ok: true, provider: "local-termux", edl: parseJsonSafe(text) });
      } catch {
        return NextResponse.json(
          {
            ok: false,
            fallbackSuggested: true,
            error: "Local Termux LLM server (127.0.0.1:8080) is not running. Switch to Gemini 2.5 Flash or start llama-server.",
          },
          { status: 503 }
        );
      }
    }

    const apiKey = req.headers.get("x-gemini-key")?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: "Gemini API key missing. Add your free key in Settings (top bar) or set GEMINI_API_KEY on Vercel." },
        { status: 400 }
      );
    }
    if (!body.wavBase64) {
      return NextResponse.json({ ok: false, error: "Missing 12kHz WAV audio payload." }, { status: 400 });
    }

    const geminiUrl = `[https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$](https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$){encodeURIComponent(apiKey)}`;
    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: systemPrompt },
              { inline_data: { mime_type: "audio/wav", data: body.wavBase64 } },
              { text: `Transcribe Hinglish/English speech with accurate word timestamps and produce the EDL JSON. Existing silence hints: ${JSON.stringify(body.segments ?? [])}` },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });

    if (!geminiRes.ok) {
      const errTxt = await geminiRes.text();
      return NextResponse.json({ ok: false, error: `Gemini API Error (${geminiRes.status}): ${errTxt.slice(0, 180)}` }, { status: 502 });
    }

    const gData = await geminiRes.json();
    const rawText: string = gData?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const edl = parseJsonSafe(rawText);
    return NextResponse.json({ ok: true, provider: "gemini-flash", edl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI edit failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
