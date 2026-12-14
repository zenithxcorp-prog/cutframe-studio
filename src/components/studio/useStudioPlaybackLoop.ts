"use client";

import { useEffect, useRef, type RefObject } from "react";
import { onSeek, playbackRef, usePlaybackStore } from "@/stores/usePlaybackStore";
import { useTimelineStore } from "@/stores/useTimelineStore";
import { useStyleStore } from "@/stores/useStyleStore";
import { useUIStore } from "@/stores/useUIStore";
import { getCanvasDimensions, getNextKeptTime } from "@/engine/zoomMath";
import { renderCompositeFrame } from "@/engine/renderCompositeFrame";
import { studioAudio } from "@/engine/audioVoiceChain";
import type { MediaDrawable } from "@/engine/brollRenderer";

export function useStudioPlaybackLoop(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>
) {
  const brollMediaMap = useRef(new Map() as Map<string, MediaDrawable>);
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const source = useTimelineStore((s) => s.source);

  // Preload B-Roll image/video elements whenever slots change
  useEffect(() => {
    const map = brollMediaMap.current;
    const activeIds = new Set(brollSlots.map((b) => b.id));
    for (const key of map.keys()) {
      if (!activeIds.has(key)) map.delete(key);
    }

    for (const slot of brollSlots) {
      if (!slot.mediaUrl || slot.mediaType === "none") {
        map.delete(slot.id);
        continue;
      }
      const existing = map.get(slot.id);
      if (existing && existing.getAttribute("data-src") === slot.mediaUrl) continue;

      if (slot.mediaType === "image") {
        const img = new Image();
        img.setAttribute("data-src", slot.mediaUrl);
        img.src = slot.mediaUrl;
        map.set(slot.id, img);
      } else if (slot.mediaType === "video") {
        const vid = document.createElement("video");
        vid.setAttribute("data-src", slot.mediaUrl);
        vid.src = slot.mediaUrl;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = "auto";
        map.set(slot.id, vid);
      }
    }
  }, [brollSlots]);

  // Sync external seek events to local <video> element
  useEffect(() => {
    return onSeek((targetTime) => {
      const vid = videoRef.current;
      if (vid && source.mode === "local-file" && vid.readyState >= 1) {
        vid.currentTime = Math.min(targetTime, vid.duration || targetTime);
      }
    });
  }, [source.mode, videoRef]);

  // Core 60fps render loop (reads Zustand via getState to avoid React re-renders)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    let lastWordId = "";

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const tl = useTimelineStore.getState();
      const st = useStyleStore.getState();
      const ui = useUIStore.getState();
      const vid = videoRef.current;
      const isLocal = tl.source.mode === "local-file" && !!tl.source.objectUrl;

      if (playbackRef.isPlaying) {
        studioAudio.ensureContext();
        if (isLocal && vid) {
          studioAudio.attachVideoElement(vid);
          if (vid.paused) {
            vid.playbackRate = Math.max(0.5, Math.min(2, playbackRef.playbackRate));
            void vid.play().catch(() => {});
          }
          playbackRef.currentTime = vid.currentTime;
        } else {
          playbackRef.currentTime += dt * playbackRef.playbackRate;
        }

        // Skip cut segments cleanly during playback
        const nextKept = getNextKeptTime(tl.segments, playbackRef.currentTime);
        if (nextKept === null || playbackRef.currentTime >= playbackRef.duration) {
          const firstKept = getNextKeptTime(tl.segments, 0) ?? 0;
          playbackRef.currentTime = firstKept;
          if (isLocal && vid) vid.currentTime = firstKept;
        } else if (Math.abs(nextKept - playbackRef.currentTime) > 0.04) {
          playbackRef.currentTime = nextKept;
          if (isLocal && vid) vid.currentTime = nextKept;
        }
      } else if (isLocal && vid && !vid.paused) {
        vid.pause();
      }

      const activeWordIdx = tl.words.findIndex(
        (w) => playbackRef.currentTime >= w.start && playbackRef.currentTime <= w.end
      );
      const isSpeaking = activeWordIdx !== -1;

      if (playbackRef.isPlaying) {
        studioAudio.applySettings(st.audio, true, isSpeaking);
        if (!isLocal && isSpeaking && !st.audio.muted) {
          const wId = tl.words[activeWordIdx].id;
          if (wId !== lastWordId) {
            lastWordId = wId;
            studioAudio.triggerSandboxVoicePulse(activeWordIdx);
          }
        }
      } else {
        studioAudio.applySettings(st.audio, false, false);
      }

      // Sync video B-Roll elements
      for (const slot of tl.brollSlots) {
        const media = brollMediaMap.current.get(slot.id);
        if (media instanceof HTMLVideoElement) {
          const inRange = playbackRef.currentTime >= slot.start && playbackRef.currentTime <= slot.end;
          if (inRange && playbackRef.isPlaying && media.paused) {
            void media.play().catch(() => {});
          } else if ((!inRange || !playbackRef.isPlaying) && !media.paused) {
            media.pause();
          }
        }
      }

      // Render composite frame at 0.5x preview resolution for crisp 60fps
      const canvas = canvasRef.current;
      if (canvas) {
        const fullDims = getCanvasDimensions(st.aspectRatio);
        const pw = Math.round(fullDims.width * 0.5);
        const ph = Math.round(fullDims.height * 0.5);
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderCompositeFrame({
            ctx,
            width: pw,
            height: ph,
            time: playbackRef.currentTime,
            videoEl: isLocal ? vid : null,
            brollMediaMap: brollMediaMap.current,
            segments: tl.segments,
            words: tl.words,
            brollSlots: tl.brollSlots,
            presetId: st.presetId,
            captions: st.captions,
            safeZone: st.safeZone,
            showSafeZoneOverlay: st.safeZone !== "off",
            splitWipePct: ui.splitWipeEnabled ? ui.splitWipePct : null,
          });
        }
      }

      // Throttle UI timecode/transcript highlight updates to ~15fps
      if (now - lastUiSync > 66) {
        lastUiSync = now;
        usePlaybackStore.getState().syncUiTime(playbackRef.currentTime);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef, videoRef]);
}
