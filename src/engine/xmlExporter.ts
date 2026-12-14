import { getCanvasDimensions, getKeptSegments } from "@/engine/zoomMath";
import type { AspectRatio, TimelineSegment } from "@/types/studio";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function generateFcp7Xml(params: {
  projectTitle: string;
  fileName: string;
  aspectRatio: AspectRatio;
  segments: TimelineSegment[];
  fps?: number;
}): string {
  const fps = params.fps ?? 30;
  const { width, height } = getCanvasDimensions(params.aspectRatio);
  const kept = getKeptSegments(params.segments);
  const safeTitle = escapeXml(params.projectTitle || "CutFrame_Edit");
  const safeFile = escapeXml(params.fileName || "source.mp4");

  let timelineFrame = 0;
  const videoClips: string[] = [];
  const audioClips: string[] = [];

  kept.forEach((seg, idx) => {
    const inF = Math.max(0, Math.round(seg.start * fps));
    const outF = Math.max(inF + 1, Math.round(seg.end * fps));
    const durF = outF - inF;
    const startF = timelineFrame;
    const endF = timelineFrame + durF;
    timelineFrame = endF;

    const s = Math.min(1.2, Math.max(1.0, seg.zoomScale ?? 1.0));
    const scalePct = Number((s * 100).toFixed(2));
    const eyeY = seg.eyeY ?? 0.32;
    const offsetYNorm = Number(((s - 1.0) * (0.5 - eyeY)).toFixed(4));

    videoClips.push(`          <clipitem id="vclip-${idx + 1}">
            <name>${safeFile}</name>
            <duration>${durF}</duration>
            <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>
            <start>${startF}</start><end>${endF}</end>
            <in>${inF}</in><out>${outF}</out>
            <file id="file-1"><name>${safeFile}</name><pathurl>file://localhost/${safeFile}</pathurl></file>
            <filter><effect><name>Basic Motion</name><effectid>basic</effectid>
              <parameter><parameterid>scale</parameterid><value>${scalePct}</value></parameter>
              <parameter><parameterid>center</parameterid><value><horiz>0</horiz><vert>${offsetYNorm}</vert></value></parameter>
            </effect></filter>
          </clipitem>`);

    audioClips.push(`          <clipitem id="aclip-${idx + 1}">
            <name>${safeFile}</name>
            <duration>${durF}</duration>
            <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>
            <start>${startF}</start><end>${endF}</end>
            <in>${inF}</in><out>${outF}</out>
            <file id="file-1" />
          </clipitem>`);
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5">
  <sequence id="seq-1">
    <name>${safeTitle}</name>
    <duration>${timelineFrame}</duration>
    <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>
    <media>
      <video>
        <format><samplecharacteristics><width>${width}</width><height>${height}</height></samplecharacteristics></format>
        <track>
${videoClips.join("\n")}
        </track>
      </video>
      <audio>
        <track>
${audioClips.join("\n")}
        </track>
      </audio>
    </media>
  </sequence>
</xmeml>`;
}
