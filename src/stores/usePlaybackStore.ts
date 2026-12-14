import { create } from "zustand";
import { SANDBOX_PRESET } from "@/data/sandboxPreset";

type SeekListener = (time: number) => void;
const seekListeners = new Set<SeekListener>();

export const playbackRef = {
  currentTime: 0.8,
  isPlaying: false,
  playbackRate: 1,
  duration: SANDBOX_PRESET.duration,
};

export function onSeek(listener: SeekListener): () => void {
  seekListeners.add(listener);
  return () => seekListeners.delete(listener);
}

interface PlaybackState {
  isPlaying: boolean;
  playbackRate: number;
  uiTime: number;
  duration: number;
  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setPlaybackRate: (rate: number) => void;
  setDuration: (duration: number) => void;
  syncUiTime: (time: number) => void;
  seekTo: (time: number) => void;
}

export const usePlaybackStore = create<PlaybackState>((set) => ({
  isPlaying: false,
  playbackRate: 1,
  uiTime: 0.8,
  duration: SANDBOX_PRESET.duration,
  setPlaying: (playing) => {
    playbackRef.isPlaying = playing;
    set({ isPlaying: playing });
  },
  togglePlay: () =>
    set((s) => {
      const next = !s.isPlaying;
      playbackRef.isPlaying = next;
      return { isPlaying: next };
    }),
  setPlaybackRate: (rate) => {
    playbackRef.playbackRate = rate;
    set({ playbackRate: rate });
  },
  setDuration: (duration) => {
    playbackRef.duration = duration;
    set({ duration });
  },
  syncUiTime: (time) => set({ uiTime: time }),
  seekTo: (time) => {
    const clamped = Math.max(0, Math.min(playbackRef.duration, time));
    playbackRef.currentTime = clamped;
    seekListeners.forEach((fn) => fn(clamped));
    set({ uiTime: clamped });
  },
}));
