import { describe, expect, it } from 'vitest';
import type { AnalysisResult, TakeMetrics } from '../../domain/model/analysis.ts';
import { toMicSettings } from '../../domain/model/mic.ts';
import { fmt, resultWarnings, statText, takeHeadroomText, tuningView, type ResultData } from './result.ts';

const data: ResultData = {
  startedAt: new Date(), sampleRate: 48000, samples: new Float32Array(0), mic: toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }),
  clipped: false, clippedTakes: [], dropouts: 0, reachedLimit: false, targetTakes: 3,
};
const take = (i: number, extra: Partial<TakeMetrics> = {}) => ({ takeIndex: i, wrongNote: false, pitchOffsetCents: 4, pitchSdCents: 6, ...extra }) as TakeMetrics;
const analysis = (takes: TakeMetrics[]) => ({ takes, summary: { pitchOffsetCents: { mean: 4, sd: 1 }, pitchSdCents: { mean: 6, sd: 0.5 } }, series: { pitchTrack: [10, null, 20] } }) as unknown as AnalysisResult;

describe('結果画面の表示', () => {
  it('数値の書式', () => {
    expect(fmt(-1.234, 1)).toBe('−1.2');
    expect(fmt(null, 1)).toBe('—');
    expect(statText({ mean: 3.21, sd: 0.456 }, 2, 'dB')).toBe('3.21 ± 0.46 dB');
    expect(statText({ mean: 3, sd: null }, 1)).toBe('3.0');
  });
  it('音割れ・吹き間違いをテイク番号つきで出す', () => {
    const w = resultWarnings({ ...data, clipped: true, clippedTakes: [2] }, analysis([take(0), take(1, { wrongNote: true }), take(2)]));
    expect(w[0]).toContain('2回目に音割れ');
    expect(w[1]).toBe('2回目は、指定した音と違う高さのようです（吹き間違い）。');
  });
  it('上限まで余裕の少ないテイク（音割れのテイクは除く）', () => {
    const a = analysis([take(0, { peakDbfs: -12 }), take(1, { peakDbfs: -3 }), take(2, { peakDbfs: -0.02 })]);
    const w = resultWarnings({ ...data, clipped: true, clippedTakes: [3] }, a);
    expect(w).toContain('2回目は上限まで6 dB未満でした（ぎりぎり）。強く吹くと割れるおそれがあります。次は少し離すと安心です。');
    expect(takeHeadroomText(a)).toBe('1回目 12.0 dB・2回目 3.0 dB（ぎりぎり）・3回目 0.0 dB（割れ）');
  });
  it('上限で3回に満たないとき（D9）', () => {
    expect(resultWarnings({ ...data, reachedLimit: true }, analysis([take(0)]))).toEqual(['上限の60秒に達しました。1回分で解析しています。']);
    expect(resultWarnings({ ...data, reachedLimit: true }, analysis([]))[0]).toContain('1回も取れませんでした');
  });
  it('高さ：テイクがあればテイクの平均、なければ全体', () => {
    expect(tuningView(analysis([take(0)]))).toMatchObject({ offset: 4, sd: 6, basis: 'takes' });
    expect(tuningView(analysis([]))).toMatchObject({ offset: 15, basis: 'whole' });
  });
});
