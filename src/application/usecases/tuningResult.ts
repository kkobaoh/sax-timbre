import { targetHz, type WrittenNote } from '../../domain/music/note.ts';
import { toCents, tuningSummary, type TuningSummary } from '../../domain/metrics/pitchTrack.ts';
import { DEFAULT_ANALYSIS, type AnalysisParams } from '../../domain/model/params.ts';
import type { Analyzer } from '../ports/Analyzer.ts';

export type TuningResult = TuningSummary & {
  note: WrittenNote;
  referencePitchHz: number;
  /** 収録全体の高さの軌跡（目標の高さからのセント、10 ms ごと）。無効は null */
  centsTrack: (number | null)[];
  hopSeconds: number;
};

/**
 * 吹き終えた後の高さのずれと揺れ（F-23、R1b）。
 * R1b では区切りがないため、収録全体の有効フレームで計算する。
 */
export async function analyzeTuning(
  analyzer: Analyzer,
  input: { samples: Float32Array; sampleRate: number; note: WrittenNote; referencePitchHz: number },
  params: AnalysisParams = DEFAULT_ANALYSIS,
): Promise<TuningResult> {
  const track = await analyzer.pitchTrack(input.samples, input.sampleRate, params);
  const centsTrack = toCents(track.hz, targetHz(input.note, input.referencePitchHz));
  return {
    ...tuningSummary(centsTrack),
    note: input.note,
    referencePitchHz: input.referencePitchHz,
    centsTrack,
    hopSeconds: track.hop / input.sampleRate,
  };
}
