import type { CancelSignal } from '../../application/ports/CancelSignal.ts';
import type { Analyzer, AnalyzeRequest } from '../../application/ports/Analyzer.ts';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { AnalysisParams, SegmentationParams } from '../../domain/model/params.ts';
import type { AnalysisIn, AnalysisOut } from './protocol.ts';

type Pending = { resolve: (r: AnalysisResult) => void; reject: (e: Error) => void };

/**
 * 解析の Worker を複数持つ。同じ録音は同じ Worker に送る（ピッチ列のキャッシュが効くように）。
 */
export class WorkerAnalyzer implements Analyzer {
  private readonly workers: (Worker | null)[];
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  constructor(size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))) {
    this.workers = Array(size).fill(null);
  }

  get size(): number {
    return this.workers.length;
  }

  private worker(index: number): Worker {
    let w = this.workers[index];
    if (!w) {
      w = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<AnalysisOut>) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result);
        else p.reject(new Error(e.data.error));
      };
      this.workers[index] = w;
    }
    return w;
  }

  analyze(req: AnalyzeRequest, params: { analysis: AnalysisParams; segmentation: SegmentationParams }, opts: { signal?: CancelSignal } = {}): Promise<AnalysisResult> {
    if (opts.signal?.aborted) return Promise.reject(new DOMException('中断しました', 'AbortError'));
    let h = 0;
    for (const c of req.key) h = (h * 31 + c.charCodeAt(0)) | 0;
    const w = this.worker(Math.abs(h) % this.workers.length);
    const id = this.nextId++;
    return new Promise<AnalysisResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      opts.signal?.addEventListener('abort', () => {
        if (this.pending.delete(id)) reject(new DOMException('中断しました', 'AbortError'));
      });
      const msg: AnalysisIn = { type: 'analyze', id, req, params };
      w.postMessage(msg);
    });
  }
}

/** jobs を同時に最大 n 個ずつ実行する */
export async function runConcurrently(jobs: (() => Promise<void>)[], n: number): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, n) }, async () => {
    while (next < jobs.length) await jobs[next++]!();
  });
  await Promise.all(lanes);
}
