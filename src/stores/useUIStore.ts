import { create } from "zustand";
import type { InspectorTab, MobileTab, WorkspaceMode } from "@/types/studio";

interface UIState {
  workspaceMode: WorkspaceMode;
  inspectorTab: InspectorTab;
  mobileTab: MobileTab;
  splitWipeEnabled: boolean;
  splitWipePct: number;
  timelineZoom: number;
  exportModalOpen: boolean;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  toggleWorkspaceMode: () => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setMobileTab: (tab: MobileTab) => void;
  toggleSplitWipe: () => void;
  setSplitWipePct: (pct: number) => void;
  setTimelineZoom: (zoom: number) => void;
  setExportModalOpen: (open: boolean) => void;
}

export const useUIStore = create<UIState>((set) => ({
  workspaceMode: "smart",
  inspectorTab: "style",
  mobileTab: "transcript",
  splitWipeEnabled: false,
  splitWipePct: 50,
  timelineZoom: 1,
  exportModalOpen: false,
  setWorkspaceMode: (workspaceMode) => set({ workspaceMode }),
  toggleWorkspaceMode: () =>
    set((s) => ({ workspaceMode: s.workspaceMode === "smart" ? "pro" : "smart" })),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setMobileTab: (mobileTab) => set({ mobileTab }),
  toggleSplitWipe: () => set((s) => ({ splitWipeEnabled: !s.splitWipeEnabled })),
  setSplitWipePct: (pct) => set({ splitWipePct: Math.max(5, Math.min(95, pct)) }),
  setTimelineZoom: (zoom) => set({ timelineZoom: Math.max(1, Math.min(4, zoom)) }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
}));
