import type { Unsubscribe } from '../../application/ports/Microphone.ts';
import type { RealtimeAnalyzer, RealtimeFrame } from '../../application/ports/RealtimeAnalyzer.ts';
import type { RealtimeIn, RealtimeOut } from './protocol.ts';

export class WorkerRealtimeAnalyzer implements RealtimeAnalyzer {
  private readonly worker = new Worker(new URL('./realtime.worker.ts', import.meta.url), { type: 'module' });
  private readonly listeners = new Set<(f: RealtimeFrame) => void>();

  constructor() {
    this.worker.onmessage = (e: MessageEvent<RealtimeOut>) => {
      for (const cb of this.listeners) cb(e.data);
    };
  }

  push(samples: Float32Array, sampleRate: number, frame: number): void {
    // 収録バッファも同じ配列を持っているので、転送せずに複製して送る
    const msg: RealtimeIn = { type: 'chunk', samples, sampleRate, frame };
    this.worker.postMessage(msg);
  }

  onFrame(cb: (f: RealtimeFrame) => void): Unsubscribe {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  reset(): void {
    const msg: RealtimeIn = { type: 'reset' };
    this.worker.postMessage(msg);
  }
}
