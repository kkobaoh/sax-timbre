import type { Metronome } from '../../application/ports/Metronome.ts';
import type { Unsubscribe } from '../../application/ports/Microphone.ts';
import { clickSamples, type ClickSound } from '../../domain/metronome/click.ts';
import { BeatClock, type Beat, type MetronomeSettings } from '../../domain/metronome/metronome.ts';

/** 予約を確かめる間隔と、どれだけ先まで予約するか（14 §14.3） */
const TICK_MS = 25;
const LOOKAHEAD_SEC = 0.12;
/** 始めの拍までの余裕（予約が間に合うように） */
const START_DELAY_SEC = 0.06;

/**
 * Web Audio で拍を鳴らす。JavaScript のタイマーは拍の予約にだけ使い、
 * 音そのものは AudioContext の時計で鳴らすので、タイマーが遅れても拍はずれない
 */
export class WebAudioMetronome implements Metronome {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private clock: BeatClock | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private settings: MetronomeSettings | null = null;
  private muted = false;
  private sound: ClickSound = 'wood';
  private clicks = new Map<string, AudioBuffer>();
  private visualTimers = new Set<ReturnType<typeof setTimeout>>();
  private listeners = new Set<(b: Beat) => void>();

  async start(settings: MetronomeSettings): Promise<void> {
    this.stop();
    this.context ??= new AudioContext();
    const ctx = this.context;
    await ctx.resume();
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.settings = settings;
    this.applyGain();
    this.clock = new BeatClock(ctx.currentTime + START_DELAY_SEC, settings.bpm, settings.beatsPerBar);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const t of this.visualTimers) clearTimeout(t);
    this.visualTimers.clear();
    // 予約済みの音も止める（出力をつないでいるノードを外す）
    this.master?.disconnect();
    this.master = null;
    this.clock = null;
  }

  update(settings: MetronomeSettings): void {
    const prev = this.settings;
    this.settings = settings;
    if (!this.clock) return;
    if (!prev || prev.bpm !== settings.bpm) this.clock.setTempo(settings.bpm);
    if (!prev || prev.beatsPerBar !== settings.beatsPerBar) this.clock.setBeatsPerBar(settings.beatsPerBar);
    this.applyGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  onBeat(cb: (beat: Beat) => void): Unsubscribe {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  setSound(sound: ClickSound): void {
    this.sound = sound;
  }

  isAudible(): boolean {
    return this.clock !== null && !this.muted && (this.settings?.volume ?? 0) > 0;
  }

  private applyGain(): void {
    if (!this.master || !this.context || !this.settings) return;
    // 音量は耳の感じ方に近づけるため2乗にする
    const g = this.muted ? 0 : this.settings.volume ** 2;
    this.master.gain.setTargetAtTime(g, this.context.currentTime, 0.005);
  }

  private schedule(): void {
    const ctx = this.context, clock = this.clock, master = this.master;
    if (!ctx || !clock || !master) return;
    const latency = ctx.outputLatency || ctx.baseLatency || 0;
    for (const beat of clock.beatsUntil(ctx.currentTime + LOOKAHEAD_SEC)) {
      this.click(ctx, master, beat);
      // 表示はその拍の音が聞こえる時刻に合わせる
      const delay = Math.max(0, (beat.time + latency - ctx.currentTime) * 1000);
      const t = setTimeout(() => {
        this.visualTimers.delete(t);
        for (const l of this.listeners) l(beat);
      }, delay);
      this.visualTimers.add(t);
    }
  }

  private click(ctx: AudioContext, out: AudioNode, beat: Beat): void {
    const key = `${this.sound}:${beat.accent}`;
    let buffer = this.clicks.get(key);
    if (!buffer) {
      const samples = clickSamples(ctx.sampleRate, beat.accent, this.sound);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.clicks.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.start(Math.max(beat.time, ctx.currentTime));
  }
}
