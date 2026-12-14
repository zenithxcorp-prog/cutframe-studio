import type { WordToken } from "@/types/studio";

const CANONICAL_MAP: Record<string, string> = {
  nhi: "nahi",
  nai: "nahi",
  nhin: "nahi",
  kyu: "kyun",
  kyon: "kyun",
  h: "hai",
  hy: "hai",
  hain: "hain",
  hu: "hoon",
  hun: "hoon",
  jindagi: "zindagi",
  jyada: "zyada",
  jada: "zyada",
  sirf: "sirf",
  bahut: "bahut",
  bht: "bahut",
  kya: "kya",
  tumhe: "tumhein",
  mujhe: "mujhe",
  abhi: "abhi",
  abi: "abhi",
};

const STOP_WORDS = new Set([
  "hai", "hain", "hoon", "ka", "ke", "ki", "ko", "mein", "me", "se", "par", "aur",
  "ya", "toh", "to", "ye", "yeh", "wo", "woh", "is", "are", "the", "of", "a", "an",
  "in", "on", "for", "with", "and", "or", "but", "that", "this", "it",
]);

export function normalizeHinglishWord(
  raw: string,
  customDict: Record<string, string> = {},
  stripShortFormPunct = true
): string {
  let cleaned = raw.trim();
  if (stripShortFormPunct) {
    cleaned = cleaned.replace(/[.,]+$/g, "");
  }
  const lower = cleaned.toLowerCase();
  if (customDict[lower]) return customDict[lower];
  if (CANONICAL_MAP[lower]) {
    const mapped = CANONICAL_MAP[lower];
    return cleaned[0] && cleaned[0] === cleaned[0].toUpperCase()
      ? mapped[0].toUpperCase() + mapped.slice(1)
      : mapped;
  }
  return cleaned;
}

export function pickChunkHighlightIndex(words: WordToken[]): number {
  let bestIdx = -1;
  let bestScore = 0;
  words.forEach((w, idx) => {
    const t = (w.normalizedText || w.text).trim();
    const lower = t.toLowerCase().replace(/[^a-z0-9₹%$]/g, "");
    if (!lower || STOP_WORDS.has(lower)) return;
    let score = 1;
    if (/[0-9₹%$]/.test(t)) score = 10;
    else if (t.length >= 6) score = 5;
    else if (t.length >= 4) score = 3;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

export function normalizeWordTokens(
  words: WordToken[],
  customDict: Record<string, string> = {}
): WordToken[] {
  return words.map((w) => ({
    ...w,
    normalizedText: normalizeHinglishWord(w.text, customDict, true),
    lowConfidence: w.confidence < 0.9,
  }));
}
