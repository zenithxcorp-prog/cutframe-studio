import type { AudioSettings, ProjectSource, TimelineSegment, WordToken } from "@/types/studio";
import { createProVoiceChain } from "@/engine/audioVoiceChain";
import { getKeptDuration, getKeptSegments } from "@/engine/zoomMath";

export async function buildProcessedExportAudio(
  source: ProjectSource,
  segments: TimelineSegment[],
  words: WordToken[],
  settings: AudioSettings
): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === "undefined") return null;
  const kept = getKeptSegments(segments);
  const totalDur = Math.max(0.2, getKeptDuration(segments));
  const sampleRate = 48000;
  const offline = new OfflineAudioContext(2, Math.ceil(totalDur * sampleRate), sampleRate);
  const chain = createProVoiceChain(offline, settings.proVoiceChain);
  const master = offline.createGain();
  master.gain.value = settings.muted ? 0 : settings.masterVolume;
  chain.output.connect(master);
  master.connect(offline.destination);

  let decoded: AudioBuffer | null = null;
  if (source.mode === "local-file" && source.objectUrl) {
    try {
      const buf = await (await fetch(source.objectUrl)).arrayBuffer();
      decoded = await offline.decodeAudioData(buf);
    } catch {
      decoded = null;
    }
  }

  let cursor = 0;
  for (const seg of kept) {
    const segDur = Math.max(0.05, seg.end - seg.start);
    if (decoded) {
      const node = offline.createBufferSource();
      node.buffer = decoded;
      node.connect(chain.input);
      node.start(cursor, seg.start, Math.min(segDur, Math.max(0.01, decoded.duration - seg.start)));
    } else {
      const segWords = words.filter((w) => w.start >= seg.start && w.end <= seg.end + 0.05);
      segWords.forEach((w, idx) => {
        const osc = offline.createOscillator();
        const env = offline.createGain();
        const t = cursor + Math.max(0, w.start - seg.start);
        osc.type = "sine";
        osc.frequency.value = 185 + (idx % 5) * 18;
        env.gain.setValueAtTime(0.001, t);
        env.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(env);
        env.connect(chain.input);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    }
    cursor += segDur;
  }

  return offline.startRendering();
}
