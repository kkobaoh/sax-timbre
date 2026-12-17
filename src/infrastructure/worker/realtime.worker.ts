/// <reference lib="webworker" />
/**
 * リアルタイム解析の Worker（チューナーと倍音）。
 * 音声はすべてリングバッファに入れ、計算は最新のチャンクにだけ行う（遅れたら古いデータを捨てる：04 §4.6）。
 */
import { RealtimeHarmonics } from '../../domain/tuner/realtimeHarmonics.ts';
import { RealtimeTuner } from '../../domain/tuner/realtimeTuner.ts';
import type { RealtimeIn, RealtimeOut } from './protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const tuner = new RealtimeTuner();
const harmonics = new RealtimeHarmonics();
let pending: Extract<RealtimeIn, { type: 'chunk' }> | null = null;
let scheduled = false;

scope.onmessage = (e: MessageEvent<RealtimeIn>) => {
  const msg = e.data;
  if (msg.type === 'reset') {
    tuner.reset();
    pending = null;
    return;
  }
  harmonics.append(msg.samples);
  pending = msg;
  if (!scheduled) {
    scheduled = true;
    setTimeout(processLatest, 0);
  }
};

function processLatest() {
  scheduled = false;
  const msg = pending;
  pending = null;
  if (!msg) return;
  const hz = tuner.push(msg.samples, msg.sampleRate);
  const out: RealtimeOut = { frame: msg.frame, hz, harmonics: harmonics.compute(hz, msg.sampleRate) };
  scope.postMessage(out);
}
