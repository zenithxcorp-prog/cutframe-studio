import { getKeptSegments } from "@/engine/zoomMath";
import type { CaptionSettings, TimelineSegment, WordToken } from "@/types/studio";

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms % 1000, 3)}`;
}

function mapSourceToKeptTime(srcTime: number, kept: TimelineSegment[]): number | null {
  let acc = 0;
  for (const seg of kept) {
    if (srcTime >= seg.start && srcTime <= seg.end) {
      return acc + (srcTime - seg.start);
    }
    acc += seg.end - seg.start;
  }
  return null;
}

export function generateSrtSubtitles(
  segments: TimelineSegment[],
  words: WordToken[],
  settings: CaptionSettings
): string {
  const kept = getKeptSegments(segments);
  const mapped: { text: string; start: number; end: number }[] = [];

  for (const w of words) {
    const tStart = mapSourceToKeptTime(w.start, kept);
    if (tStart === null) continue;
    const tEnd = mapSourceToKeptTime(w.end, kept) ?? tStart + Math.max(0.15, w.end - w.start);
    const label = settings.normalizeHinglish ? w.normalizedText || w.text : w.text;
    if (label.trim()) mapped.push({ text: label.trim(), start: tStart, end: Math.max(tStart + 0.1, tEnd) });
  }

  const chunkSize = Math.max(2, Math.min(6, settings.maxWordsPerChunk || 3));
  const blocks: string[] = [];
  let cueIndex = 1;

  for (let i = 0; i < mapped.length; i += chunkSize) {
    const slice = mapped.slice(i, i + chunkSize);
    if (slice.length === 0) continue;
    const start = slice[0].start;
    const end = slice[slice.length - 1].end;
    const line = slice.map((s) => s.text).join(" ");
    blocks.push(`${cueIndex}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line}`);
    cueIndex++;
  }

  return blocks.join("\n\n") + (blocks.length ? "\n" : "");
}

export function downloadTextFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
