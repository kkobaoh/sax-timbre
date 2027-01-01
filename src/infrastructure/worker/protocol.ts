/** Worker とのメッセージの型 */
import type { AnalyzeRequest } from '../../application/ports/Analyzer.ts';
import type { RealtimeFrame } from '../../application/ports/RealtimeAnalyzer.ts';
import type { BreathAnalysis, BreathContext, BreathReuse } from '../../domain/longtone/analyzeBreath.ts';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { AnalysisParams, SegmentationParams } from '../../domain/model/params.ts';

export type RealtimeIn =
  | { type: 'chunk'; samples: Float32Array; sampleRate: number; frame: number }
  | { type: 'reset' };
export type RealtimeOut = RealtimeFrame;

export type AnalysisIn = {
  type: 'analyze';
  id: number;
  req: AnalyzeRequest;
  params: { analysis: AnalysisParams; segmentation: SegmentationParams };
};

export type AnalysisOut =
  | { id: number; ok: true; result: AnalysisResult }
  | { id: number; ok: false; error: string };

export type LongToneIn = { id: number; samples: Float32Array; sampleRate: number; ctx: BreathContext; reuse?: BreathReuse };
export type LongToneOut =
  | { id: number; ok: true; result: BreathAnalysis }
  | { id: number; ok: false; error: string };
