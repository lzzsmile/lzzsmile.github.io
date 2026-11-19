import type { VoiceId, VoiceSettings } from '../types';

interface VoicePreset {
  name: string;
  description: string;
  semitones: number;
  low: number;
  high: number;
  mid: number;
  robotMix: number;
  carrierHz: number;
  drive: number;
}

/** Sound presets use pitch shift + tone shaping. They are not AI speaker clones. */
export const VOICE_PRESETS: Record<VoiceId, VoicePreset> = {
  original: { name: '原声', description: '保留自然声音', semitones: 0, low: 0, high: 0, mid: 0, robotMix: 0, carrierHz: 65, drive: 0 },
  bright: { name: '清亮', description: '轻盈明亮', semitones: 2.5, low: -2, high: 3, mid: 1.5, robotMix: 0, carrierHz: 65, drive: 0 },
  deep: { name: '低沉', description: '温厚低音', semitones: -3.5, low: 2.5, high: -2, mid: -1, robotMix: 0, carrierHz: 65, drive: 0 },
  toon: { name: '卡通', description: '俏皮小角色', semitones: 6.5, low: -3, high: 2, mid: 1, robotMix: 0, carrierHz: 65, drive: 0 },
  robot: { name: '机械', description: '复古电子声', semitones: 0, low: -1, high: 1, mid: 2.5, robotMix: 0.65, carrierHz: 65, drive: 0.12 },
  monster: { name: '怪兽', description: '低音与颗粒感', semitones: -6, low: 3, high: -2.5, mid: -1, robotMix: 0.15, carrierHz: 35, drive: 0.28 },
};

const DEFAULT_SETTINGS: VoiceSettings = { preset: 'original', intensity: 0.75, monitor: false, syncOffsetMs: 0 };
const clamp = (value: number, min: number, max: number) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;

export class VoiceEngine {
  public onStateChange?: (state: string) => void;
  public onError?: (error: Error) => void;
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: AudioWorkletNode | null = null;
  private output: MediaStreamAudioDestinationNode | null = null;
  private low: BiquadFilterNode | null = null;
  private high: BiquadFilterNode | null = null;
  private mid: BiquadFilterNode | null = null;
  private delay: DelayNode | null = null;
  private monitor: GainNode | null = null;
  private monitorConnected = false;
  private nodes: AudioNode[] = [];
  private level = 0;
  private failure = false;
  private generation = 0;
  private primePromise: Promise<void> | null = null;
  private loadedContext: AudioContext | null = null;
  private settings: VoiceSettings = { ...DEFAULT_SETTINGS };

  get contextState(): string { return this.failure ? 'error' : (this.ctx?.state ?? 'closed'); }

  private createContext(): AudioContext {
    const AudioContextCtor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) throw new Error('当前浏览器不支持实时音频处理，请使用较新的 Safari。');
    const context = new AudioContextCtor({ latencyHint: 'interactive' });
    this.ctx = context;
    this.failure = false;
    context.onstatechange = () => {
      if (this.ctx === context) this.onStateChange?.(this.contextState);
    };
    return context;
  }

  /** Call synchronously inside the camera-start click, before awaiting permission. */
  prime(): void {
    const context = this.ctx && this.ctx.state !== 'closed' ? this.ctx : this.createContext();
    this.primePromise = context.resume();
    // The caller may cancel camera permission before start() awaits this promise.
    void this.primePromise.catch(() => {});
  }

  async start(stream: MediaStream, settings: VoiceSettings): Promise<MediaStream> {
    const generation = ++this.generation;
    const microphone = stream.getAudioTracks()[0];
    if (!microphone || microphone.readyState !== 'live') throw new Error('没有可用的麦克风音轨，请允许麦克风权限。');
    this.clearGraph();
    const context = this.ctx && this.ctx.state !== 'closed' ? this.ctx : this.createContext();
    this.failure = false;
    const resume = this.primePromise ?? context.resume();
    try {
      if (!context.audioWorklet) throw new Error('当前浏览器不支持 AudioWorklet，请通过 HTTPS 在较新的 Safari 中打开。');
      await resume;
      const moduleURL = new URL(`${import.meta.env?.BASE_URL ?? './'}worklets/voice-processor.js`, document.baseURI);
      if (this.loadedContext !== context) {
        await context.audioWorklet.addModule(moduleURL.href);
        this.loadedContext = context;
      }
      if (this.ctx !== context || generation !== this.generation) throw new Error('音频初始化已取消。');

      this.source = context.createMediaStreamSource(new MediaStream([microphone]));
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 65;
      highpass.Q.value = 0.707;
      this.processor = new AudioWorkletNode(context, 'morph-voice', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers',
      });
      this.processor.port.onmessage = ({ data }) => {
        if (data?.type === 'level' && Number.isFinite(data.rms)) this.level = clamp(data.rms, 0, 1);
      };
      this.processor.onprocessorerror = () => {
        if (this.ctx !== context) return;
        this.failure = true;
        this.onStateChange?.('error');
        this.onError?.(new Error('实时变声处理已中断，请停止录制后重新开启相机。'));
      };
      this.low = context.createBiquadFilter();
      this.low.type = 'lowshelf'; this.low.frequency.value = 180;
      this.mid = context.createBiquadFilter();
      this.mid.type = 'peaking'; this.mid.frequency.value = 1500; this.mid.Q.value = 0.75;
      this.high = context.createBiquadFilter();
      this.high.type = 'highshelf'; this.high.frequency.value = 3000;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -9; compressor.knee.value = 12; compressor.ratio.value = 3;
      compressor.attack.value = 0.003; compressor.release.value = 0.15;
      const safety = context.createWaveShaper();
      const curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) {
        const x = i * 2 / (curve.length - 1) - 1;
        // Transparent at typical mic levels; softly bounded before encode/monitor.
        curve[i] = Math.abs(x) <= 0.85 ? x : Math.sign(x) * (0.85 + 0.13 * Math.tanh((Math.abs(x) - 0.85) / 0.13));
      }
      safety.curve = curve;
      this.delay = context.createDelay(1);
      this.output = context.createMediaStreamDestination();
      this.monitor = context.createGain();
      this.monitor.gain.value = 0;
      this.nodes = [this.source, highpass, this.processor, this.low, this.mid, this.high, compressor, safety, this.delay];
      for (let i = 0; i < this.nodes.length - 1; i++) this.nodes[i].connect(this.nodes[i + 1]);
      this.delay.connect(this.output);
      this.delay.connect(this.monitor);
      this.setSettings(settings);
      await context.resume();
      this.onStateChange?.(this.contextState);
      return this.output.stream;
    } catch (error) {
      if (this.ctx === context && generation === this.generation) this.stop();
      else if (this.ctx !== context && context.state !== 'closed') void context.close().catch(() => {});
      throw error;
    }
  }

  setSettings(settings: VoiceSettings): void {
    const preset = Object.hasOwn(VOICE_PRESETS, settings.preset) ? settings.preset : 'original';
    this.settings = {
      preset, intensity: clamp(settings.intensity, 0, 1), monitor: Boolean(settings.monitor),
      syncOffsetMs: clamp(settings.syncOffsetMs, 0, 1000),
    };
    if (!this.ctx || !this.processor) return;
    const p = VOICE_PRESETS[preset];
    const amount = this.settings.intensity;
    this.processor.port.postMessage({
      type: 'configure', semitones: p.semitones * amount, robotMix: p.robotMix * amount,
      carrierHz: p.carrierHz, drive: p.drive * amount,
    });
    const time = this.ctx.currentTime;
    this.low?.gain.setTargetAtTime(p.low * amount, time, 0.025);
    this.mid?.gain.setTargetAtTime(p.mid * amount, time, 0.025);
    this.high?.gain.setTargetAtTime(p.high * amount, time, 0.025);
    this.delay?.delayTime.setTargetAtTime(this.settings.syncOffsetMs / 1000, time, 0.025);
    if (this.monitor) {
      if (this.settings.monitor && !this.monitorConnected) {
        this.monitor.connect(this.ctx.destination);
        this.monitorConnected = true;
        this.monitor.gain.setTargetAtTime(0.65, time, 0.02);
      } else if (!this.settings.monitor && this.monitorConnected) {
        this.monitor.gain.cancelScheduledValues(time);
        this.monitor.gain.setValueAtTime(0, time);
        this.monitor.disconnect();
        this.monitorConnected = false;
      }
    }
  }

  /** Unweighted source microphone RMS, 0..1, refreshed about 15 times/second. */
  getLevel(): number { return this.level; }

  /** Nominal estimate only: grains span a range. Real A/V sync needs device testing. */
  getLatencyMs(): number {
    return 53 + 6 + (this.ctx?.baseLatency ?? 0) * 1000 + this.settings.syncOffsetMs;
  }

  async resume(): Promise<void> {
    if (this.failure) throw new Error('声音处理发生错误，请重新开启相机。');
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.resume();
  }

  private clearGraph(): void {
    if (this.processor) {
      this.processor.port.onmessage = null;
      this.processor.onprocessorerror = null;
      this.processor.port.close();
    }
    for (const node of this.nodes) { try { node.disconnect(); } catch { /* already disconnected */ } }
    try { this.monitor?.disconnect(); } catch { /* already disconnected */ }
    // Only destination tracks belong to this engine. The camera's mic is untouched.
    this.output?.stream.getTracks().forEach(track => track.stop());
    this.nodes = []; this.source = null; this.processor = null; this.output = null;
    this.low = null; this.mid = null; this.high = null; this.delay = null; this.monitor = null;
    this.monitorConnected = false; this.level = 0; this.failure = false;
  }

  stop(): void {
    this.generation++;
    this.clearGraph();
    const context = this.ctx;
    this.ctx = null;
    this.primePromise = null;
    this.loadedContext = null;
    if (context) {
      context.onstatechange = null;
      if (context.state !== 'closed') void context.close().catch(() => {});
    }
  }
}
