/**
 * 収録のワークレット（04-audio-pipeline.md §4.0）。
 * 入力をモノラルにまとめ、4096点ごとに通し番号と先頭のフレーム番号を付けてメインスレッドへ送る。
 * メインスレッドから 'flush' が来たら、たまっている分をすぐ送る。
 */
import { CHUNK_FRAMES } from '../../domain/model/capture.ts';

export type CaptureMessage = { seq: number; frame: number; samples: Float32Array };

class CaptureProcessor extends AudioWorkletProcessor {
  private buffer = new Float32Array(CHUNK_FRAMES);
  private filled = 0;
  private startFrame = 0;
  private seq = 0;
  private flushRequested = false;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      if (e.data === 'flush') this.flushRequested = true;
    };
  }

  process(inputs: Float32Array[][]): boolean {
    const channels = inputs[0] ?? [];
    const n = channels[0]?.length ?? 128;
    let offset = 0;
    while (offset < n) {
      if (this.filled === 0) this.startFrame = currentFrame + offset;
      const take = Math.min(n - offset, CHUNK_FRAMES - this.filled);
      for (let i = 0; i < take; i++) {
        let sum = 0;
        for (const ch of channels) sum += ch[offset + i] ?? 0;
        this.buffer[this.filled + i] = channels.length > 0 ? sum / channels.length : 0;
      }
      this.filled += take;
      offset += take;
      if (this.filled === CHUNK_FRAMES) this.send();
    }
    if (this.flushRequested) {
      this.flushRequested = false;
      if (this.filled > 0) this.send();
    }
    return true;
  }

  private send(): void {
    const samples = this.buffer.slice(0, this.filled);
    const msg: CaptureMessage = { seq: this.seq++, frame: this.startFrame, samples };
    this.port.postMessage(msg, [samples.buffer]);
    this.filled = 0;
  }
}

registerProcessor('capture', CaptureProcessor);
