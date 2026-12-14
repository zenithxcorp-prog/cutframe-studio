"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { usePlaybackStore } from "@/stores/usePlaybackStore";
import { formatTimecode } from "@/engine/zoomMath";
import type { BRollFitMode, BRollSlot } from "@/types/studio";

const FIT_MODES: { id: BRollFitMode; label: string }[] = [
  { id: "smart-fill", label: "Smart Fill" },
  { id: "dual-blur", label: "Dual-Blur" },
  { id: "split-50-50", label: "50/50 Split" },
];

export function BRollTab() {
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const updateBRollFit = useTimelineStore((s) => s.updateBRollFit);
  const setBRollMedia = useTimelineStore((s) => s.setBRollMedia);
  const toggleBRollKenBurns = useTimelineStore((s) => s.toggleBRollKenBurns);
  const seekTo = usePlaybackStore((s) => s.seekTo);

  const handleFilePick = (slot: BRollSlot, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (slot.mediaUrl) URL.revokeObjectURL(slot.mediaUrl);
    const url = URL.createObjectURL(file);
    const mediaType = file.type.startsWith("video/") ? "video" : "image";
    setBRollMedia(slot.id, url, mediaType, file.name);
    seekTo(slot.start + 0.1);
    e.target.value = "";
  };

  const clearMedia = (slot: BRollSlot) => {
    if (slot.mediaUrl) URL.revokeObjectURL(slot.mediaUrl);
    setBRollMedia(slot.id, null, "none", undefined);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-studio-text">Contextual B-Roll Cue Slots</h3>
        <p className="text-[11px] text-studio-muted">
          Drop a local image or clip — zero server upload, zero black bars.
        </p>
      </div>

      <div className="space-y-2.5">
        {brollSlots.map((slot) => (
          <div
            key={slot.id}
            className="rounded-md border border-studio-border bg-studio-canvas/70 p-3 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <button
                  onClick={() => seekTo(slot.start)}
                  className="font-mono text-[10px] tabular-nums text-studio-accent hover:underline"
                >
                  [{formatTimecode(slot.start)}–{formatTimecode(slot.end)}]
                </button>
                <p className="text-xs font-semibold text-studio-text">{slot.cueTitle}</p>
              </div>
              {slot.mediaUrl && (
                <button
                  onClick={() => clearMedia(slot)}
                  className="p-1 text-studio-muted hover:text-red-400 transition-colors"
                  title="Remove B-Roll media"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <p className="text-[11px] text-studio-secondary leading-snug">
              {slot.cueDescription}
            </p>

            <label className="flex items-center justify-center gap-1.5 w-full py-2 px-2.5 rounded border border-dashed border-studio-border bg-studio-card hover:bg-studio-hover text-xs text-studio-text cursor-pointer transition-colors">
              <ImagePlus className="w-3.5 h-3.5 text-studio-secondary shrink-0" />
              <span className="truncate">
                {slot.mediaName ? slot.mediaName : "Choose Local Image / Video"}
              </span>
              <input
                type="file"
                accept="image/*,video/mp4,video/webm"
                onChange={(e) => handleFilePick(slot, e)}
                className="hidden"
              />
            </label>

            <div className="grid grid-cols-3 gap-1">
              {FIT_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateBRollFit(slot.id, m.id)}
                  className={`text-[10px] py-1 px-1.5 rounded border transition-colors ${
                    slot.fitMode === m.id
                      ? "border-studio-accent bg-studio-accent/15 text-studio-text font-medium"
                      : "border-studio-border bg-studio-canvas text-studio-muted hover:text-studio-secondary"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-studio-border/60">
              <span className="text-[11px] text-studio-secondary">Smooth Ken Burns (Images)</span>
              <button
                onClick={() => toggleBRollKenBurns(slot.id)}
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  slot.kenBurns
                    ? "border-studio-keep text-green-400 bg-studio-keep/10"
                    : "border-studio-border text-studio-muted"
                }`}
              >
                {slot.kenBurns ? "ON" : "OFF"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
