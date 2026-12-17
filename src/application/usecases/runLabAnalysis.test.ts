import { describe, expect, it } from 'vitest';
import type { AnalysisResult, TakeMetrics } from '../../domain/model/analysis.ts';
import { DEFAULT_SEGMENTATION } from '../../domain/model/params.ts';
import type { Recording } from '../../domain/model/recording.ts';
import { DEFAULT_LAB_PARAMS } from '../../domain/validation/paramsRange.ts';
import type { Analyzer } from '../ports/Analyzer.ts';
import { FixedClock, InMemoryRecordingRepository } from '../testing/fakes.ts';
import { runLabAnalysis } from './runLabAnalysis.ts';

function rec(id: string, style: string, createdAt: string): Recording {
  return {
    id, createdAt, note: 'G4', settingId: null, playingStyleId: style, performer: 'self', source: 'mic', sameCondition: true,
    sampleRate: 8000, durationSamples: 1, audioId: `a-${id}`, takes: [], segmentationParams: DEFAULT_SEGMENTATION, preRollFrameDb: null,
    referencePitchHz: 442, mic: null, clipped: { any: false, takes: [] }, dropouts: 0, memo: '', appVersion: 't',
  };
}

describe('runLabAnalysis', () => {
  it('割り当てた吹き方の録音だけを解析し、条件と日でまとめて判定する', async () => {
    const repo = new InMemoryRecordingRepository();
    const brightnessOf: Record<string, number> = { A: 5, B: 3, C: 5 };
    let i = 0;
    for (const day of ['2026-12-10', '2026-12-11']) {
      for (const style of ['A', 'B', 'C', 'other']) {
        const r = rec(`${day}-${style}`, style, `${day}T10:00:00Z`);
        await repo.save(r, { id: r.audioId, sampleRate: 8000, pcm16: new Int16Array(4).buffer }, null);
      }
    }
    const analyzer: Analyzer = {
      analyze: async (req) => {
        const style = req.key.split('-').at(-1)!;
        const takes = [0, 1, 2].map((k) => ({ takeIndex: k, brightness: brightnessOf[style]! + (k - 1) * 0.1 + (i++ % 2) * 0.01, harmonicsDb: Array(15).fill(-10) }) as unknown as TakeMetrics);
        return { takes } as AnalysisResult;
      },
    };
    const progress: [number, number][] = [];
    const run = await runLabAnalysis(
      { repo, analyzer, clock: new FixedClock(), tzOffsetMinutes: 0 },
      { note: 'G4', a: 'A', b: 'B', control: 'C' },
      DEFAULT_LAB_PARAMS,
      { onProgress: (d, t) => progress.push([d, t]) },
    );
    expect(run.takes).toHaveLength(18);
    expect(progress.at(-1)).toEqual([6, 6]);
    const b = run.judgements.find((j) => j.metric === 'brightness')!;
    expect(b.verdict).toBe('adopted');
    expect(b.days.map((d) => d.day)).toEqual(['2026-12-10', '2026-12-11']);
    expect(run.judgements.find((j) => j.metric === 'hnrDb')!.verdict).toBe('insufficient');
  });
});
