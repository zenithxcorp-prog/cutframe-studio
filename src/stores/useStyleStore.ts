import { create } from "zustand";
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
  },
  audio: {
    proVoiceChain: true,
    bgmDuckingPct: 65,
    muted: false,
    masterVolume: 0.9,
  },
  setPreset: (presetId) =>
    set((s) => ({
      presetId,
      captions: {
        ...s.captions,
        maxWordsPerChunk: presetId === "hormozi-punch" ? 3 : 5,
        fontSize: presetId === "hormozi-punch" ? 56 : presetId === "clean-storytelling" ? 44 : 42,
      },
    })),
  setAspectRatio: (aspectRatio) => set({ aspectRatio }),
  setSafeZone: (safeZone) => set({ safeZone }),
  updateCaptions: (patch) => set((s) => ({ captions: { ...s.captions, ...patch } })),
  updateAudio: (patch) => set((s) => ({ audio: { ...s.audio, ...patch } })),
}));
