/// <reference lib="webworker" />
/** ロングトーンのひと息の解析の Worker。domain の純粋関数を呼ぶだけ */
import { analyzeBreath } from '../../domain/longtone/analyzeBreath.ts';
import type { LongToneIn, LongToneOut } from './protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<LongToneIn>) => {
  const { id, samples, sampleRate, ctx, reuse } = e.data;
  let out: LongToneOut;
  try {
    out = { id, ok: true, result: analyzeBreath(samples, sampleRate, ctx, reuse) };
  } catch (err) {
    out = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  scope.postMessage(out);
};
