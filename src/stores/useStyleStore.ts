import { create } from "zustand";
import { ARCHETYPE_PRESETS } from "@/data/archetypePresets";
import type {
  AspectRatio,
  AudioSettings,
  CaptionSettings,
  SafeZoneMode,
  StylePresetId,
} from "@/types/studio";

interface StyleState {
  presetId: StylePresetId;
  aspectRatio: AspectRatio;
  safeZone: SafeZoneMode;
  captions: CaptionSettings;
  audio: AudioSettings;
  setPreset: (presetId: StylePresetId) => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setSafeZone: (mode: SafeZoneMode) => void;
  updateCaptions: (patch: Partial<CaptionSettings>) => void;
  updateAudio: (patch: Partial<AudioSettings>) => void;
}

export const useStyleStore = create<StyleState>((set) => ({
  presetId: "hormozi-punch",
  aspectRatio: "9:16",
  safeZone: "yt-shorts",
  captions: {
    enabled: true,
    fontSize: 54,
    yPositionPct: 70,
    normalizeHinglish: true,
    maxWordsPerChunk: 3,
    hookOnly: false,
  },
  audio: {
    proVoiceChain: true,
    bgmDuckingPct: 65,
    muted: false,
    masterVolume: 0.9,
    voiceGender: "male",
  },
  setPreset: (presetId) =>
    set((s) => {
      const p = ARCHETYPE_PRESETS[presetId] ?? ARCHETYPE_PRESETS["hormozi-punch"];
      return {
        presetId,
        safeZone: p.defaultSafeZone,
        captions: {
          ...s.captions,
          enabled: p.captionsEnabled,
          hookOnly: p.hookOnlyCaptions,
          maxWordsPerChunk: p.maxWordsPerChunk,
          fontSize: presetId === "hormozi-punch" ? 56 : presetId === "ugc-ad" ? 50 : 44,
        },
      };
    }),
  setAspectRatio: (aspectRatio) => set({ aspectRatio }),
  setSafeZone: (safeZone) => set({ safeZone }),
  updateCaptions: (patch) => set((s) => ({ captions: { ...s.captions, ...patch } })),
  updateAudio: (patch) => set((s) => ({ audio: { ...s.audio, ...patch } })),
}));
