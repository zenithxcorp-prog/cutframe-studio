import type { AspectRatio, TimelineSegment } from "@/types/studio";

export function getCanvasDimensions(ratio: AspectRatio): { width: number; height: number } {
  if (ratio === "16:9") return { width: 1920, height: 1080 };
  if (ratio === "1:1") return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  const whole = Math.floor(rem);
  const cs = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function getActiveSegment(
  segments: TimelineSegment[],
  time: number
): TimelineSegment | undefined {
  return segments.find((s) => time >= s.start && time < s.end) ?? segments[segments.length - 1];
}

export function getNextKeptTime(segments: TimelineSegment[], time: number): number | null {
  for (const seg of segments) {
    if (seg.status === "cut") continue;
    if (time >= seg.start && time < seg.end - 0.015) return time;
    if (seg.start > time) return seg.start;
  }
  return null;
}

export function getKeptSegments(segments: TimelineSegment[]): TimelineSegment[] {
  return segments.filter((s) => s.status !== "cut");
}

export function getKeptDuration(segments: TimelineSegment[]): number {
  return getKeptSegments(segments).reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);
}

export function computeEyeLineZoomTransform(
  scale: number,
  canvasW: number,
  canvasH: number
): { scale: number; offsetX: number; offsetY: number } {
  const clamped = Math.max(1.0, Math.min(1.25, scale));
  const posOffsetY = (clamped - 1.0) * (0.5 - 0.32);
  return {
    scale: clamped,
    offsetX: 0,
    offsetY: posOffsetY * canvasH,
  };
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}
