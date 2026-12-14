import type { AudioSettings } from "@/types/studio";

export interface VoiceChainNodes {
  input: GainNode;
  output: GainNode;
  hpf: BiquadFilterNode;
  mudCut: BiquadFilterNode;
  presence: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  limiter: DynamicsCompressorNode;
}

export function createProVoiceChain(
  ctx: BaseAudioContext,
  enabled: boolean
): VoiceChainNodes {
  const input = ctx.createGain();
  const output = ctx.createGain();

  const hpf = ctx.createBiquadFilter();
  hpf.type = "highpass";
  hpf.frequency.value = enabled ? 85 : 10;

  const mudCut = ctx.createBiquadFilter();
  mudCut.type = "peaking";
  mudCut.frequency.value = 280;
  mudCut.Q.value = 1.2;
  mudCut.gain.value = enabled ? -3 : 0;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 3200;
  presence.Q.value = 1.0;
  presence.gain.value = enabled ? 2 : 0;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = enabled ? -18 : 0;
  compressor.knee.value = 12;
  compressor.ratio.value = enabled ? 3.5 : 1;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1;
  limiter.knee.value = 0;
  limiter.ratio.value = enabled ? 20 : 1;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.05;

  input.connect(hpf);
  hpf.connect(mudCut);
  mudCut.connect(presence);
  presence.connect(compressor);
  compressor.connect(limiter);
  limiter.connect(output);

  return { input, output, hpf, mudCut, presence, compressor, limiter };
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private chain: VoiceChainNodes | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmOsc: OscillatorNode | null = null;
  private mediaSourceMap = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();
  private lastPulseTime = 0;

  ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.chain = createProVoiceChain(this.ctx, true);
      this.masterGain = this.ctx.createGain();
      this.chain.output.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Subtle low studio ambient pad for BGM ducking demonstration
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0;
      this.bgmOsc = this.ctx.createOscillator();
      this.bgmOsc.type = "triangle";
      this.bgmOsc.frequency.value = 110;
      this.bgmOsc.connect(this.bgmGain);
      this.bgmGain.connect(this.masterGain);
      this.bgmOsc.start();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  attachVideoElement(video: HTMLVideoElement): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.chain) return;
    if (this.mediaSourceMap.has(video)) return;
    try {
      const src = ctx.createMediaElementSource(video);
      src.connect(this.chain.input);
      this.mediaSourceMap.set(video, src);
    } catch {
      // Already attached or unsupported element state
    }
  }

  applySettings(settings: AudioSettings, isPlaying: boolean, isSpeaking: boolean): void {
    if (!this.ctx || !this.chain || !this.masterGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const on = settings.proVoiceChain;

    this.chain.hpf.frequency.setTargetAtTime(on ? 85 : 10, now, 0.03);
    this.chain.mudCut.gain.setTargetAtTime(on ? -3 : 0, now, 0.03);
    this.chain.presence.gain.setTargetAtTime(on ? 2 : 0, now, 0.03);
    this.chain.compressor.ratio.setTargetAtTime(on ? 3.5 : 1, now, 0.03);
    this.chain.limiter.ratio.setTargetAtTime(on ? 20 : 1, now, 0.03);

    const vol = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(vol, now, 0.03);

    const baseBgm = isPlaying ? 0.035 : 0;
    const duckFactor = isSpeaking ? 1 - (settings.bgmDuckingPct / 100) * 0.85 : 1;
    this.bgmGain.gain.setTargetAtTime(baseBgm * duckFactor, now, 0.08);
  }

  triggerSandboxVoicePulse(wordIndex: number): void {
    if (!this.ctx || !this.chain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPulseTime < 0.14) return;
    this.lastPulseTime = now;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 185 + (wordIndex % 5) * 18;
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(env);
    env.connect(this.chain.input);
    osc.start(now);
    osc.stop(now + 0.14);
  }
}

export const studioAudio = new StudioAudioEngine();
