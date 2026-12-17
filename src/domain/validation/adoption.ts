/** 検証ラボの集計と採用判定（12 §12.4） */
import { mean, sd } from '../metrics/pitchTrack.ts';

export type Condition = 'a' | 'b' | 'control';

/** 1テイクの値。metric → 値（計算できなければ null） */
export type TakeSample = { day: string; condition: Condition; values: Record<string, number | null> };

export type ConditionStat = { n: number; mean: number | null; sd: number | null };

export type DayJudgement = {
  day: string;
  a: ConditionStat;
  b: ConditionStat;
  control: ConditionStat;
  delta: number | null;
  /** 2·s */
  twoS: number | null;
  deltaControl: number | null;
  /** |Δ| > 2s */
  large: boolean;
  /** |Δc| ≥ 0.5·|Δ| */
  controlSimilar: boolean;
  /** その日の判定に必要な値がそろっているか（A・Bとも2テイク以上、対照1テイク以上） */
  complete: boolean;
};

export type Reason =
  | 'needs-two-days'
  | 'incomplete-day'
  | 'small-difference'
  | 'direction-differs'
  | 'control-similar';

export type MetricJudgement = {
  metric: string;
  days: DayJudgement[];
  verdict: 'adopted' | 'rejected' | 'insufficient';
  reasons: Reason[];
};

export const REASON_TEXT: Record<Reason, string> = {
  'needs-two-days': '判定には2日分が必要です',
  'incomplete-day': 'テイクが足りない日があります（A・Bは2テイク以上、対照は1テイク以上）',
  'small-difference': 'AとBの差が、ばらつきの2倍を超えない日があります',
  'direction-differs': '差の向きが日によって違います',
  'control-similar': '休憩の前後（対照）でも同程度の差が出ています',
};

function conditionStat(v: number[]): ConditionStat {
  return { n: v.length, mean: v.length ? mean(v) : null, sd: sd(v) };
}

export function judgeDay(day: string, samples: TakeSample[], metric: string): DayJudgement {
  const pick = (c: Condition) =>
    samples.filter((s) => s.day === day && s.condition === c).map((s) => s.values[metric]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const a = conditionStat(pick('a'));
  const b = conditionStat(pick('b'));
  const control = conditionStat(pick('control'));
  const complete = a.sd !== null && b.sd !== null && control.n >= 1;
  const delta = a.mean !== null && b.mean !== null ? a.mean - b.mean : null;
  const s = a.sd !== null && b.sd !== null ? Math.sqrt((a.sd ** 2 + b.sd ** 2) / 2) : null;
  const twoS = s === null ? null : 2 * s;
  const deltaControl = a.mean !== null && control.mean !== null ? a.mean - control.mean : null;
  const large = delta !== null && twoS !== null && Math.abs(delta) > twoS;
  const controlSimilar = delta !== null && deltaControl !== null && Math.abs(deltaControl) >= 0.5 * Math.abs(delta);
  return { day, a, b, control, delta, twoS, deltaControl, large, controlSimilar, complete };
}

export function judgeMetric(metric: string, samples: TakeSample[]): MetricJudgement {
  const dayList = [...new Set(samples.map((s) => s.day))].sort();
  const days = dayList.map((d) => judgeDay(d, samples, metric));
  const reasons: Reason[] = [];
  if (days.length < 2) reasons.push('needs-two-days');
  if (days.some((d) => !d.complete)) reasons.push('incomplete-day');
  if (reasons.length) return { metric, days, verdict: 'insufficient', reasons };

  if (days.some((d) => !d.large)) reasons.push('small-difference');
  const signs = new Set(days.map((d) => Math.sign(d.delta!)));
  if (signs.size > 1) reasons.push('direction-differs');
  if (days.some((d) => d.controlSimilar)) reasons.push('control-similar');
  return { metric, days, verdict: reasons.length ? 'rejected' : 'adopted', reasons };
}

/** 日（端末のローカル日付 YYYY-MM-DD）。offsetMinutes は Date#getTimezoneOffset の値 */
export function localDay(iso: string, offsetMinutes: number): string {
  const t = new Date(Date.parse(iso) - offsetMinutes * 60_000);
  return t.toISOString().slice(0, 10);
}
