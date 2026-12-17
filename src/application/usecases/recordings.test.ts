import { describe, expect, it } from 'vitest';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import { toMicSettings } from '../../domain/model/mic.ts';
import { ANALYSIS_VERSION } from '../../domain/model/params.ts';
import type { Analyzer } from '../ports/Analyzer.ts';
import { FixedClock, InMemoryRecordingRepository, SequentialIds } from '../testing/fakes.ts';
import { analysisFor, loadRecording, saveRecording } from './recordings.ts';

const captured: CapturedRecording = {
  startedAt: new Date('2026-12-17T10:00:00Z'), sampleRate: 8000, samples: new Float32Array([0, 0.5, -1, 0.25]),
  mic: toMicSettings({ autoGainControl: false }), clipped: true, dropouts: 0, reachedLimit: false, levelTrack: [],
  preRollFrameDb: [-70], takes: [{ start: 1, end: 4 }], reachedTargetTakes: false,
};

const fakeAnalysis = (version = ANALYSIS_VERSION) => ({ analysisVersion: version, takes: [{ take: { start: 1, end: 4 } }] }) as unknown as AnalysisResult;

describe('録音の保存と読み込み', () => {
  it('録音・音声（16bit）・解析結果を保存し、読み戻せる', async () => {
    const repo = new InMemoryRecordingRepository();
    const rec = await saveRecording({ repo, ids: new SequentialIds() }, captured, fakeAnalysis(), {
      note: 'G4', settingId: 's1', playingStyleId: 'p1', referencePitchHz: 442, appVersion: 'test',
    });
    expect(rec).toMatchObject({ id: 'id-1', audioId: 'id-2', note: 'G4', settingId: 's1', playingStyleId: 'p1', durationSamples: 4, takes: [{ start: 1, end: 4 }], clipped: { any: true, takes: [1] }, preRollFrameDb: [-70] });
    const loaded = await loadRecording(repo, 'id-1');
    expect(Array.from(loaded!.samples).map((v) => Number(v.toFixed(3)))).toEqual([0, 0.5, -1, 0.25]);
    expect(loaded!.analysis!.recordingId).toBe('id-1');
  });

  it('解析結果が今の版なら計算し直さない。古い版やなければ Worker で計算する', async () => {
    const repo = new InMemoryRecordingRepository();
    await saveRecording({ repo, ids: new SequentialIds() }, captured, fakeAnalysis(ANALYSIS_VERSION - 1), { note: 'G4', settingId: null, playingStyleId: null, referencePitchHz: 442, appVersion: 't' });
    const calls: string[] = [];
    const analyzer: Analyzer = { analyze: async (req) => (calls.push(req.key), fakeAnalysis()) };
    const loaded = (await loadRecording(repo, 'id-1'))!;
    await analysisFor(analyzer, new FixedClock(), loaded, ANALYSIS_VERSION);
    expect(calls).toEqual(['id-1']);
    await analysisFor(analyzer, new FixedClock(), { ...loaded, analysis: { ...fakeAnalysis(), recordingId: 'id-1' } }, ANALYSIS_VERSION);
    expect(calls).toHaveLength(1);
  });
});
