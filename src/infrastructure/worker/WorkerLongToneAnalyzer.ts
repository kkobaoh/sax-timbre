import type { LongToneAnalyzer } from '../../application/ports/LongToneAnalyzer.ts';
import type { BreathAnalysis, BreathContext, BreathReuse } from '../../domain/longtone/analyzeBreath.ts';
import type { LongToneIn, LongToneOut } from './protocol.ts';

export class WorkerLongToneAnalyzer implements LongToneAnalyzer {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (r: BreathAnalysis) => void; reject: (e: Error) => void }>();

  analyze(samples: Float32Array, sampleRate: number, ctx: BreathContext, reuse?: BreathReuse): Promise<BreathAnalysis> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: LongToneIn = { id, samples, sampleRate, ctx, reuse };
      this.start().postMessage(msg);
    });
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./longtone.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<LongToneOut>) => {
      const p = this.pending.get(e.data.id);
      this.pending.delete(e.data.id);
      if (e.data.ok) p?.resolve(e.data.result);
      else p?.reject(new Error(e.data.error));
    };
    // Worker ごと落ちたら（メモリ不足など）、待っている分を失敗にして次から作り直す
    w.onerror = () => {
      for (const p of this.pending.values()) p.reject(new Error('解析の処理が止まりました'));
      this.pending.clear();
      w.terminate();
      this.worker = null;
    };
    return (this.worker = w);
  }
}
