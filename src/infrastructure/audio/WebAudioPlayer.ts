import type { AudioPlayer } from '../../application/ports/AudioPlayer.ts';

/** Web Audio で再生する。再生用の AudioContext はマイク用とは別に持つ */
export class WebAudioPlayer implements AudioPlayer {
  private context: AudioContext | null = null;
  private current: { source: AudioBufferSourceNode; done: () => void } | null = null;

  async play(all: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void> {
    this.stop();
    const samples = range ? all.subarray(Math.max(0, range.start), Math.min(all.length, range.end)) : all;
    this.context ??= new AudioContext();
    const ctx = this.context;
    await ctx.resume();
    const buffer = ctx.createBuffer(1, Math.max(1, samples.length), sampleRate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    return new Promise<void>((resolve) => {
      const done = () => {
        if (this.current?.source === source) this.current = null;
        resolve();
      };
      source.onended = done;
      this.current = { source, done };
      source.start();
    });
  }

  stop(): void {
    const cur = this.current;
    if (!cur) return;
    this.current = null;
    cur.source.onended = null;
    try {
      cur.source.stop();
    } catch {
      // すでに止まっている
    }
    cur.done();
  }
}
