import { create } from "zustand";
import type { AdaptiveStyleDNA, BRollFitMode, StylePresetId } from "@/types/studio";

const STORAGE_KEY = "cutframe_style_dna_v2";

const DEFAULT_DNA: AdaptiveStyleDNA = {
  version: "v2",
  videosEdited: 0,
  preferredPreset: "hormozi-punch",
  preferredBRollFit: "smart-fill",
  cutAggressiveness: 0.7,
  zoomFrequency: 0.5,
  captionsEnabledRate: 0.9,
  spellingDictionary: {},
  brandVault: [
    { name: "Personal Channel", accentHex: "#2563EB", preset: "hormozi-punch" },
    { name: "Storytelling Client", accentHex: "#10B981", preset: "clean-storytelling" },
  ],
  incognitoMode: false,
};

function huberUpdate(current: number, target: number, videosEdited: number, delta = 0.2): number {
  const err = target - current;
  const dampened = Math.abs(err) <= delta ? err : Math.sign(err) * delta;
  const lr = Math.max(0.12, 0.35 / Math.sqrt(Math.max(1, videosEdited + 1)));
  return Number(Math.max(0, Math.min(1, current + lr * dampened)).toFixed(3));
}

function persistDNA(dna: AdaptiveStyleDNA): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dna));
  } catch {}
}

function loadDNA(): AdaptiveStyleDNA {
  if (typeof window === "undefined") return DEFAULT_DNA;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DNA;
    return { ...DEFAULT_DNA, ...JSON.parse(raw), version: "v2" };
  } catch {
    return DEFAULT_DNA;
  }
}

interface StyleDNAState {
  dna: AdaptiveStyleDNA;
  hydrate: () => void;
  toggleIncognito: () => void;
  recordEditAction: (action: {
    type: "keep-cut" | "undo-cut" | "preset" | "broll-fit" | "zoom-toggle" | "caption-toggle";
    preset?: StylePresetId;
    fit?: BRollFitMode;
    enabled?: boolean;
  }) => void;
  addSpellingFix: (wrongWord: string, correctWord: string) => void;
  addBrandProfile: (name: string, accentHex: string, preset: StylePresetId) => void;
  markVideoExported: () => void;
  exportDNAJson: () => string;
  importDNAJson: (raw: string) => boolean;
}

export const useStyleDNAStore = create<StyleDNAState>((set, get) => ({
  dna: DEFAULT_DNA,

  hydrate: () => set({ dna: loadDNA() }),

  toggleIncognito: () =>
    set((s) => {
      const next = { ...s.dna, incognitoMode: !s.dna.incognitoMode };
      persistDNA(next);
      return { dna: next };
    }),

  recordEditAction: (action) =>
    set((s) => {
      if (s.dna.incognitoMode) return s;
      const next: AdaptiveStyleDNA = { ...s.dna };
      if (action.type === "keep-cut") next.cutAggressiveness = huberUpdate(next.cutAggressiveness, 0.9, next.videosEdited);
      if (action.type === "undo-cut") next.cutAggressiveness = huberUpdate(next.cutAggressiveness, 0.25, next.videosEdited);
      if (action.type === "preset" && action.preset) next.preferredPreset = action.preset;
      if (action.type === "broll-fit" && action.fit) next.preferredBRollFit = action.fit;
      if (action.type === "zoom-toggle") next.zoomFrequency = huberUpdate(next.zoomFrequency, action.enabled ? 0.85 : 0.15, next.videosEdited);
      if (action.type === "caption-toggle") next.captionsEnabledRate = huberUpdate(next.captionsEnabledRate, action.enabled ? 1 : 0, next.videosEdited);
      persistDNA(next);
      return { dna: next };
    }),

  addSpellingFix: (wrongWord, correctWord) =>
    set((s) => {
      const key = wrongWord.trim().toLowerCase();
      const val = correctWord.trim();
      if (!key || !val || key === val.toLowerCase()) return s;
      const next: AdaptiveStyleDNA = {
        ...s.dna,
        spellingDictionary: { ...s.dna.spellingDictionary, [key]: val },
      };
      persistDNA(next);
      return { dna: next };
    }),

  addBrandProfile: (name, accentHex, preset) =>
    set((s) => {
      const next: AdaptiveStyleDNA = {
        ...s.dna,
        brandVault: [...s.dna.brandVault, { name, accentHex, preset }],
      };
      persistDNA(next);
      return { dna: next };
    }),

  markVideoExported: () =>
    set((s) => {
      if (s.dna.incognitoMode) return s;
      const next: AdaptiveStyleDNA = { ...s.dna, videosEdited: s.dna.videosEdited + 1 };
      persistDNA(next);
      return { dna: next };
    }),

  exportDNAJson: () => JSON.stringify(get().dna, null, 2),

  importDNAJson: (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.version !== "v2") return false;
      const next: AdaptiveStyleDNA = { ...DEFAULT_DNA, ...parsed, version: "v2" };
      persistDNA(next);
      set({ dna: next });
      return true;
    } catch {
      return false;
    }
  },
}));
