import type { Analyzer, PitchTrackResult } from '../../application/ports/Analyzer.ts';
import type { AnalysisParams } from '../../domain/model/params.ts';
import type { AnalysisIn, AnalysisOut } from './protocol.ts';

type Pending = { resolve: (v: never) => void; reject: (e: Error) => void };

export class WorkerAnalyzer implements Analyzer {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  private request<T>(msg: Omit<AnalysisIn, 'id'>): Promise<T> {
    if (!this.worker) {
      this.worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<AnalysisOut>) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result as never);
        else p.reject(new Error(e.data.error));
      };
    }
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: never) => void, reject });
      this.worker!.postMessage({ ...msg, id });
    });
  }

  pitchTrack(samples: Float32Array, sampleRate: number, params: AnalysisParams): Promise<PitchTrackResult> {
    return this.request({ type: 'pitch-track', samples, sampleRate, params });
  }
}
