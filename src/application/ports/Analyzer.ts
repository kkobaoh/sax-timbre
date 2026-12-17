import type { CancelSignal } from './CancelSignal.ts';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { AnalysisParams, SegmentationParams } from '../../domain/model/params.ts';
import type { WrittenNote } from '../../domain/music/note.ts';

export type AnalyzeRequest = {
  /** キャッシュの鍵（保存済みなら録音ID）。同じ鍵ならピッチ列を使い回してよい */
  key: string;
  samples: Float32Array;
  sampleRate: number;
  note: WrittenNote;
  referencePitchHz: number;
  preRollFrameDb: number[] | null;
  computedAt: string;
};

/** Worker：区切りと解析（05、04 §4.4） */
export interface Analyzer {
  analyze(req: AnalyzeRequest, params: { analysis: AnalysisParams; segmentation: SegmentationParams }, opts?: { signal?: CancelSignal }): Promise<AnalysisResult>;
}
