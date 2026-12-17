/** 検証ラボの表示用の変換 */
import type { MetricJudgement } from '../../domain/validation/adoption.ts';
import { REASON_TEXT } from '../../domain/validation/adoption.ts';

export const VERDICT_TEXT = { adopted: '採用', rejected: '不採用', insufficient: '判定できません' } as const;

export function verdictReasons(j: MetricJudgement): string {
  return j.reasons.map((r) => REASON_TEXT[r]).join('／');
}

/** 正式な値での判定と違う指標 */
export function differsFromOfficial(trial: MetricJudgement, official: MetricJudgement | undefined): boolean {
  return !!official && official.verdict !== trial.verdict;
}

/** 点の図の縦軸の範囲（少し余白をとる） */
export function axisRange(values: number[]): { min: number; max: number } {
  if (values.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.1;
  return { min: min - pad, max: max + pad };
}
