import { create } from "zustand";
import type { ExportStateData } from "@/types/studio";

interface ExportStore extends ExportStateData {
  setExportState: (patch: Partial<ExportStateData>) => void;
  resetExport: () => void;
}

const INITIAL_EXPORT: ExportStateData = {
  status: "idle",
  progressPct: 0,
  fps: 0,
  elapsedSec: 0,
  currentFrame: 0,
  totalFrames: 0,
  downloadUrl: null,
  fileSizeBytes: 0,
  errorMessage: null,
};

export const useExportStore = create<ExportStore>((set, get) => ({
  ...INITIAL_EXPORT,
  setExportState: (patch) => set((s) => ({ ...s, ...patch })),
  resetExport: () => {
    const prevUrl = get().downloadUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    set(INITIAL_EXPORT);
  },
}));
