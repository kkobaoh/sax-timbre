import type { BreathAnalysis, BreathContext, BreathReuse } from '../../domain/longtone/analyzeBreath.ts';

/** Worker：ひと息を音ごとに分けて測る（15 §15.4、§15.5） */
export interface LongToneAnalyzer {
  analyze(samples: Float32Array, sampleRate: number, ctx: BreathContext, reuse?: BreathReuse): Promise<BreathAnalysis>;
}
