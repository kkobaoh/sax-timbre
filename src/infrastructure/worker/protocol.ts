/** Worker とのメッセージの型 */
import type { PitchTrackResult } from '../../application/ports/Analyzer.ts';
import type { RealtimeFrame } from '../../application/ports/RealtimeAnalyzer.ts';
import type { AnalysisParams } from '../../domain/model/params.ts';

export type RealtimeIn =
  | { type: 'chunk'; samples: Float32Array; sampleRate: number; frame: number }
  | { type: 'reset' };
export type RealtimeOut = RealtimeFrame;

export type AnalysisIn = { type: 'pitch-track'; id: number; samples: Float32Array; sampleRate: number; params: AnalysisParams };

export type AnalysisOut =
  | { id: number; ok: true; result: PitchTrackResult }
  | { id: number; ok: false; error: string };
