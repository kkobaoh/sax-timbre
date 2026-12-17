/// <reference lib="webworker" />
/** 吹き終えた後の解析の Worker：区切り → 解析。domain の純粋関数を呼ぶだけ */
import { analyzeRecording, pitchParamsKey } from '../../domain/metrics/analyze.ts';
import { pitchTrack, type Track } from '../../domain/metrics/pitchTrack.ts';
import { segmentAll } from '../../domain/segmentation/segmenter.ts';
import type { AnalysisIn, AnalysisOut } from './protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
/** 検証ラボで同じ録音を何度も計算するため、ピッチ列を覚えておく（最大200件） */
const pitchCache = new Map<string, Track>();

scope.onmessage = (e: MessageEvent<AnalysisIn>) => {
  const { id, req, params } = e.data;
  try {
    const seg = segmentAll(req.samples, req.sampleRate, params.segmentation, req.preRollFrameDb);
    const cacheKey = `${req.key}|${req.sampleRate}|${req.samples.length}|${pitchParamsKey(params.analysis)}`;
    let whole = pitchCache.get(cacheKey);
    if (!whole) {
      whole = pitchTrack(req.samples, req.sampleRate, params.analysis);
      pitchCache.set(cacheKey, whole);
      if (pitchCache.size > 200) pitchCache.delete(pitchCache.keys().next().value!);
    }
    const result = analyzeRecording(
      {
        samples: req.samples,
        sampleRate: req.sampleRate,
        takes: seg.takes,
        note: req.note,
        referencePitchHz: req.referencePitchHz,
        segmentation: { backgroundDb: seg.backgroundDb, thresholdDb: seg.thresholdDb, tooShort: seg.tooShort },
        computedAt: req.computedAt,
      },
      params.analysis,
      whole,
    );
    const out: AnalysisOut = { id, ok: true, result };
    scope.postMessage(out);
  } catch (err) {
    const out: AnalysisOut = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
    scope.postMessage(out);
  }
};
