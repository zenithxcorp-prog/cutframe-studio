import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from "mediabunny";
import type {
  AspectRatio,
  AudioSettings,
  BRollSlot,
  CaptionSettings,
  ProjectSource,
  SafeZoneMode,
  StylePresetId,
  TimelineSegment,
  WordToken,
} from "@/types/studio";
import { getCanvasDimensions, getKeptSegments } from "@/engine/zoomMath";
import { renderCompositeFrame } from "@/engine/renderCompositeFrame";
import { buildProcessedExportAudio } from "@/engine/exportAudioBuilder";
import type { MediaDrawable } from "@/engine/brollRenderer";

export interface ExportProgress {
  progressPct: number;
  fps: number;
  elapsedSec: number;
  currentFrame: number;
  totalFrames: number;
}

export interface LocalExportParams {
  source: ProjectSource;
  segments: TimelineSegment[];
  words: WordToken[];
  brollSlots: BRollSlot[];
  aspectRatio: AspectRatio;
  presetId: StylePresetId;
  captions: CaptionSettings;
  safeZone: SafeZoneMode;
  audio: AudioSettings;
  onProgress: (p: ExportProgress) => void;
  signal?: AbortSignal;
}

export async function checkWebCodecsSupport(width: number, height: number): Promise<boolean> {
  if (typeof window === "undefined" || typeof VideoEncoder === "undefined") return false;
  if (typeof VideoEncoder.isConfigSupported !== "function") return false;
  const codecs = ["avc1.4d002a", "avc1.640028", "avc1.42001f"];
  for (const codec of codecs) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 5_000_000,
        framerate: 30,
      });
      if (res.supported) return true;
    } catch {
      // Try next H.264 profile
    }
  }
  return false;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const safeTime = Math.min(Math.max(0, timeSec), Math.max(0, (video.duration || timeSec) - 0.02));
    if (Math.abs(video.currentTime - safeTime) < 0.01) return resolve();
    const timer = window.setTimeout(done, 350);
    function done() {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", done);
      resolve();
    }
    video.addEventListener("seeked", done, { once: true });
    video.currentTime = safeTime;
  });
}

type BRollMap = Map<string, MediaDrawable>;
async function loadBRollMap(slots: BRollSlot[]): Promise<BRollMap> {
  const map = new Map() as Map<string, MediaDrawable>;
  await Promise.all(
    slots.map(async (slot) => {
      if (!slot.mediaUrl || slot.mediaType === "none") return;
      if (slot.mediaType === "image") {
        const img = new Image();
        img.src = slot.mediaUrl;
        await img.decode().catch(() => {});
        map.set(slot.id, img);
      } else {
        const vid = document.createElement("video");
        vid.src = slot.mediaUrl;
        vid.muted = true;
        vid.preload = "auto";
        await new Promise<void>((r) => {
          vid.onloadeddata = () => r();
          vid.onerror = () => r();
        });
        map.set(slot.id, vid);
      }
    })
  );
  return map;
}

export async function exportLocalMp4(params: LocalExportParams): Promise<Blob> {
  const fps = 30;
  const frameDur = 1 / fps;
  const { width, height } = getCanvasDimensions(params.aspectRatio);
  const kept = getKeptSegments(params.segments);
  if (kept.length === 0) throw new Error("No kept segments to export. Keep at least one segment.");

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  let videoEl: HTMLVideoElement | null = null;
  if (params.source.mode === "local-file" && params.source.objectUrl) {
    videoEl = document.createElement("video");
    videoEl.src = params.source.objectUrl;
    videoEl.muted = true;
    videoEl.preload = "auto";
    await new Promise<void>((resolve, reject) => {
      videoEl!.onloadeddata = () => resolve();
      videoEl!.onerror = () => reject(new Error("Could not load local video for export."));
    });
  }

  const brollMap = await loadBRollMap(params.brollSlots);
  const audioBuffer = await buildProcessedExportAudio(
    params.source,
    params.segments,
    params.words,
    params.audio
  );

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });

  const videoSource = new CanvasSource(canvas, { codec: "avc", bitrate: QUALITY_HIGH });
  output.addVideoTrack(videoSource, { frameRate: fps });

  let audioSource: AudioBufferSource | null = null;
  if (audioBuffer) {
    audioSource = new AudioBufferSource({ codec: "aac", bitrate: 128_000 });
    output.addAudioTrack(audioSource);
  }

  await output.start();

  const timelineSamples: number[] = [];
  for (const seg of kept) {
    const count = Math.max(1, Math.round((seg.end - seg.start) * fps));
    for (let i = 0; i < count; i++) {
      timelineSamples.push(seg.start + i * frameDur);
    }
  }

  const totalFrames = timelineSamples.length;
  const t0 = performance.now();

  for (let i = 0; i < totalFrames; i++) {
    if (params.signal?.aborted) throw new Error("Export cancelled by user.");
    const srcTime = timelineSamples[i];
    if (videoEl) await seekVideo(videoEl, srcTime);

    renderCompositeFrame({
      ctx,
      width,
      height,
      time: srcTime,
      videoEl,
      brollMediaMap: brollMap,
      segments: params.segments,
      words: params.words,
      brollSlots: params.brollSlots,
      presetId: params.presetId,
      captions: params.captions,
      safeZone: params.safeZone,
      showSafeZoneOverlay: false,
      splitWipePct: null,
    });

    await videoSource.add(i * frameDur, frameDur);

    if (i % 3 === 0 || i === totalFrames - 1) {
      const elapsedSec = Math.max(0.05, (performance.now() - t0) / 1000);
      params.onProgress({
        progressPct: Math.round(((i + 1) / totalFrames) * 100),
        fps: Math.round((i + 1) / elapsedSec),
        elapsedSec,
        currentFrame: i + 1,
        totalFrames,
      });
    }
  }

  if (audioSource && audioBuffer) {
    await audioSource.add(audioBuffer);
  }

  await output.finalize();
  if (!target.buffer) throw new Error("MP4 muxing produced an empty buffer.");
  return new Blob([target.buffer], { type: "video/mp4" });
}
