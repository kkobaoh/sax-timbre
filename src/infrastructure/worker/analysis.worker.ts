/// <reference lib="webworker" />
/** 吹き終えた後の解析の Worker。domain の純粋関数を呼ぶだけ */
import { pitchTrack } from '../../domain/metrics/pitchTrack.ts';
import type { AnalysisIn, AnalysisOut } from './protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<AnalysisIn>) => {
  const msg = e.data;
  try {
    if (msg.type === 'pitch-track') {
      const t = pitchTrack(msg.samples, msg.sampleRate, msg.params);
      const out: AnalysisOut = { id: msg.id, ok: true, result: { hop: t.hop, window: t.window, hz: t.values } };
      scope.postMessage(out);
    }
  } catch (err) {
    const out: AnalysisOut = { id: msg.id, ok: false, error: err instanceof Error ? err.message : String(err) };
    scope.postMessage(out);
  }
};
