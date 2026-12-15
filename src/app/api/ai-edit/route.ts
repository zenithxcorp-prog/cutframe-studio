import { NextRequest, NextResponse } from "next/server";
import { buildDirectorSystemPrompt, parseJsonSafe, transcribeWithGroq } from "@/engine/aiPromptBuilder";
import { sanitizeEdlOutput } from "@/engine/edlSanitizer";
import type { AdaptiveStyleDNA, AIProviderMode, BRollSlot, StylePresetId, TimelineSegment, WordToken } from "@/types/studio";

export const maxDuration = 60;

interface AIEditBody {
  provider?: AIProviderMode;
  wavBase64?: string;
  duration: number;
  presetId: StylePresetId;
  segments?: TimelineSegment[];
  words?: WordToken[];
  brollSlots?: BRollSlot[];
  styleDNA?: AdaptiveStyleDNA;
  editCommand?: string;
  localEndpoint?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AIEditBody;
    const provider: AIProviderMode = body.provider ?? "gemini-flash";
    const duration = Math.max(0.5, Number(body.duration) || 15);
    const systemPrompt = buildDirectorSystemPrompt(body.presetId, duration, body.styleDNA);
    const isChatEdit = Boolean(body.editCommand?.trim());

    if (provider === "local-termux") {
      const endpoint = body.localEndpoint || "http://127.0.0.1:8080/v1/chat/completions";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "local-llm", temperature: 0.2,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: `Command: "${body.editCommand || "Optimize pacing"}". State: ${JSON.stringify({ segments: body.segments ?? [], words: body.words ?? [], brollSlots: body.brollSlots ?? [] })}` },
            ],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const edl = sanitizeEdlOutput(parseJsonSafe(data?.choices?.[0]?.message?.content ?? "{}"), duration, body.segments ?? []);
        return NextResponse.json({ ok: true, provider: "local-termux", edl });
      } catch {
        return NextResponse.json({ ok: false, fallbackSuggested: true, error: "Local Termux LLM (127.0.0.1:8080) not running. Switch to Gemini Flash." }, { status: 503 });
      }
    }

    const apiKey = req.headers.get("x-gemini-key")?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return NextResponse.json({ ok: false, error: "Gemini API key missing. Add it in AI Settings." }, { status: 400 });
    if (!isChatEdit && !body.wavBase64) return NextResponse.json({ ok: false, error: "Missing audio payload." }, { status: 400 });

    const groqKey = req.headers.get("x-groq-key")?.trim() || process.env.GROQ_API_KEY?.trim();
    const parts: Record<string, unknown>[] = [{ text: systemPrompt }];

    if (isChatEdit) {
      parts.push({ text: `USER EDIT COMMAND: "${body.editCommand}". Apply ONLY this edit to existing EDL and return full JSON.\nCurrent EDL: ${JSON.stringify({ segments: body.segments ?? [], words: body.words ?? [], brollSlots: body.brollSlots ?? [] })}` });
    } else {
      const groq = groqKey && body.wavBase64 ? await transcribeWithGroq(body.wavBase64, groqKey) : null;
      if (groq && groq.words.length > 0) {
        parts.push({ text: `Use these EXACT Whisper word timestamps (keep timestamps accurate) + silence hints to generate EDL JSON.\nWords: ${JSON.stringify(groq.words)}\nSilence Hints: ${JSON.stringify(body.segments ?? [])}` });
      } else {
        parts.push({ inline_data: { mime_type: "audio/wav", data: body.wavBase64 } });
        parts.push({ text: `Transcribe Hinglish/English speech with tight word timestamps aligned to these silence hints: ${JSON.stringify(body.segments ?? [])}` });
      }
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.2 } }),
    });
    if (!gRes.ok) {
      const errTxt = await gRes.text();
      return NextResponse.json({ ok: false, error: `Gemini Error (${gRes.status}): ${errTxt.slice(0, 160)}` }, { status: 502 });
    }

    const gData = await gRes.json();
    const rawText: string = gData?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const edl = sanitizeEdlOutput(parseJsonSafe(rawText), duration, body.segments ?? []);
    return NextResponse.json({ ok: true, provider: "gemini-flash", edl });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "AI edit failed" }, { status: 500 });
  }
}
