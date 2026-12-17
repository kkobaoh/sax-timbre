import type { AnalysisParams } from '../../domain/model/params.ts';

export type PitchTrackResult = {
  hop: number;
  window: number;
  /** フレームごとの基音（Hz）。無効は null */
  hz: (number | null)[];
};

/** Worker：吹き終えた後の解析 */
export interface Analyzer {
  pitchTrack(samples: Float32Array, sampleRate: number, params: AnalysisParams): Promise<PitchTrackResult>;
}
