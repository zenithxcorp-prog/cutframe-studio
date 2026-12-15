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
  const brollMediaMap = useRef(new Map<string, MediaDrawable>());
  const seekLockRef = useRef({ until: 0, target: -1 });
  const brollSlots = useTimelineStore((s) => s.brollSlots);
  const source = useTimelineStore((s) => s.source);

  useEffect(() => {
    const map = brollMediaMap.current;
    const activeIds = new Set(brollSlots.map((b) => b.id));
    for (const key of map.keys()) if (!activeIds.has(key)) map.delete(key);
    for (const slot of brollSlots) {
      if (!slot.mediaUrl || slot.mediaType === "none") { map.delete(slot.id); continue; }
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
        vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = "auto";
        map.set(slot.id, vid);
      }
    }
  }, [brollSlots]);

  useEffect(() => {
    return onSeek((targetTime) => {
      const vid = videoRef.current;
      if (vid && source.mode === "local-file" && vid.readyState >= 1) {
        const maxT = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration - 0.02 : targetTime;
        const safe = Math.max(0, Math.min(targetTime, maxT));
        seekLockRef.current = { until: performance.now() + 400, target: safe };
        vid.currentTime = safe;
      }
    });
  }, [source.mode, videoRef]);

  useEffect(() => {
    let rafId = 0, lastTs = performance.now(), lastUiSync = 0, lastWordId = "";
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const tl = useTimelineStore.getState(), st = useStyleStore.getState(), ui = useUIStore.getState();
      const vid = videoRef.current;
      const isLocal = tl.source.mode === "local-file" && !!tl.source.objectUrl;
      const dur = isLocal && vid && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : playbackRef.duration;

      if (playbackRef.isPlaying) {
        studioAudio.ensureContext();
        if (isLocal && vid) {
          studioAudio.attachVideoElement(vid);
          if (vid.paused && !vid.seeking && !vid.ended) {
            vid.playbackRate = Math.max(0.5, Math.min(2, playbackRef.playbackRate));
            void vid.play().catch(() => {});
          }
          if (!vid.seeking) playbackRef.currentTime = vid.currentTime;
        } else {
          playbackRef.currentTime += dt * playbackRef.playbackRate;
        }

        if (seekLockRef.current.target >= 0 && playbackRef.currentTime > seekLockRef.current.target + 0.25) {
          seekLockRef.current.target = -1;
        }
        const locked = now < seekLockRef.current.until || (isLocal && !!vid?.seeking);
        if (!locked) {
          const cur = playbackRef.currentTime;
          const nextKept = getNextKeptTime(tl.segments, cur);
          if (nextKept === null || cur >= dur - 0.04) {
            const first = getNextKeptTime(tl.segments, 0) ?? 0;
            playbackRef.currentTime = first;
            if (isLocal && vid) { seekLockRef.current = { until: now + 450, target: first }; vid.currentTime = first; }
          } else if (nextKept > cur + 0.14 && Math.abs(nextKept - seekLockRef.current.target) > 0.12) {
            const jumpTo = Math.min(nextKept + 0.02, Math.max(0, dur - 0.05));
            playbackRef.currentTime = jumpTo;
            if (isLocal && vid) { seekLockRef.current = { until: now + 450, target: jumpTo }; vid.currentTime = jumpTo; }
          }
        }
      } else if (isLocal && vid && !vid.paused) {
        vid.pause();
      }

      const activeWordIdx = tl.words.findIndex((w) => playbackRef.currentTime >= w.start && playbackRef.currentTime <= w.end);
      const isSpeaking = activeWordIdx !== -1;
      studioAudio.applySettings(st.audio, playbackRef.isPlaying, playbackRef.isPlaying && isSpeaking);
      if (playbackRef.isPlaying && !isLocal && isSpeaking && !st.audio.muted) {
        const wId = tl.words[activeWordIdx].id;
        if (wId !== lastWordId) { lastWordId = wId; studioAudio.triggerSandboxVoicePulse(activeWordIdx); }
      }

      for (const slot of tl.brollSlots) {
        const media = brollMediaMap.current.get(slot.id);
        if (media instanceof HTMLVideoElement) {
          const inRange = playbackRef.currentTime >= slot.start && playbackRef.currentTime <= slot.end;
          if (inRange && playbackRef.isPlaying && media.paused) void media.play().catch(() => {});
          else if ((!inRange || !playbackRef.isPlaying) && !media.paused) media.pause();
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const fullDims = getCanvasDimensions(st.aspectRatio);
        const pw = Math.round(fullDims.width * 0.5), ph = Math.round(fullDims.height * 0.5);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderCompositeFrame({
            ctx, width: pw, height: ph, time: playbackRef.currentTime,
            videoEl: isLocal ? vid : null, brollMediaMap: brollMediaMap.current,
            segments: tl.segments, words: tl.words, brollSlots: tl.brollSlots,
            presetId: st.presetId, captions: st.captions, safeZone: st.safeZone,
            showSafeZoneOverlay: st.safeZone !== "off",
            splitWipePct: ui.splitWipeEnabled ? ui.splitWipePct : null,
          });
        }
      }
      if (now - lastUiSync > 66) { lastUiSync = now; usePlaybackStore.getState().syncUiTime(playbackRef.currentTime); }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef, videoRef]);
}
