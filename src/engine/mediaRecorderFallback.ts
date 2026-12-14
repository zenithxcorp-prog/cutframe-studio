import { getCanvasDimensions, getKeptDuration, getKeptSegments } from "@/engine/zoomMath";
import { renderCompositeFrame } from "@/engine/renderCompositeFrame";
import type { LocalExportParams } from "@/engine/localExporter";
import type { MediaDrawable } from "@/engine/brollRenderer";

function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

async function waitForVideoSeek(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.02) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done, { once: true });
    video.currentTime = timeSec;
    setTimeout(done, 250);
  });
}

export async function exportWithMediaRecorder(params: LocalExportParams): Promise<Blob> {
  const mimeType = pickRecorderMime();
  if (!mimeType) throw new Error("MediaRecorder is not supported in this browser.");

  const { width, height } = getCanvasDimensions(params.aspectRatio);
  const kept = getKeptSegments(params.segments);
  const totalDur = Math.max(0.2, getKeptDuration(params.segments));
  const fps = 24;
  const totalFrames = Math.max(1, Math.round(totalDur * fps));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize 2D export canvas.");

  let videoEl: HTMLVideoElement | null = null;
  if (params.source.mode === "local-file" && params.source.objectUrl) {
    videoEl = document.createElement("video");
    videoEl.src = params.source.objectUrl;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await new Promise<void>((resolve) => {
      videoEl!.onloadeddata = () => resolve();
      videoEl!.onerror = () => resolve();
      videoEl!.load();
    });
  }

  const stream = canvas.captureStream(fps);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const brollMap = new Map<string, MediaDrawable>();
  const startWall = performance.now();
  recorder.start(250);

  let frameIdx = 0;
  for (const seg of kept) {
    const segDur = Math.max(0.05, seg.end - seg.start);
    const segFrames = Math.max(1, Math.round(segDur * fps));
    for (let f = 0; f < segFrames; f++) {
      if (params.signal?.aborted) {
        recorder.stop();
        throw new Error("Export cancelled.");
      }
      const srcTime = seg.start + f / fps;
      if (videoEl) await waitForVideoSeek(videoEl, srcTime);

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
      });

      frameIdx++;
      const elapsedSec = (performance.now() - startWall) / 1000;
      params.onProgress({
        progressPct: Math.min(99, Math.round((frameIdx / totalFrames) * 100)),
        fps: Math.round(frameIdx / Math.max(0.1, elapsedSec)),
        elapsedSec,
        currentFrame: frameIdx,
        totalFrames,
      });
      await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
    }
  }

  recorder.stop();
  return stopped;
}
