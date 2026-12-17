import { describe, expect, it } from 'vitest';
import { judgeDay, judgeMetric, localDay, type Condition, type TakeSample } from './adoption.ts';

const takes = (day: string, condition: Condition, values: number[]): TakeSample[] =>
  values.map((v) => ({ day, condition, values: { m: v } }));

/** A は mean 10・sd 1、B は mean 10−delta・sd 1、対照は mean 10−dc */
function dayOf(day: string, delta: number, dc = 0): TakeSample[] {
  return [...takes(day, 'a', [9, 10, 11]), ...takes(day, 'b', [9 - delta, 10 - delta, 11 - delta]), ...takes(day, 'control', [10 - dc])];
}

describe('採用判定', () => {
  it('Δ・2s・Δc を計算する', () => {
    const d = judgeDay('d1', dayOf('d1', 3, 1), 'm');
    expect(d.delta).toBeCloseTo(3);
    expect(d.twoS).toBeCloseTo(2);
    expect(d.deltaControl).toBeCloseTo(1);
    expect(d.large).toBe(true);
    expect(d.controlSimilar).toBe(false);
  });

  it('2日とも差が大きく同じ向き、対照は小さい → 採用', () => {
    const j = judgeMetric('m', [...dayOf('d1', 3), ...dayOf('d2', 2.5)]);
    expect(j.verdict).toBe('adopted');
    expect(j.reasons).toEqual([]);
  });

  it('境界：|Δ| = 2s は不採用', () => {
    const j = judgeMetric('m', [...dayOf('d1', 2), ...dayOf('d2', 3)]);
    expect(j.verdict).toBe('rejected');
    expect(j.reasons).toEqual(['small-difference']);
  });

  it('向きが日によって違えば不採用', () => {
    expect(judgeMetric('m', [...dayOf('d1', 3), ...dayOf('d2', -3)]).reasons).toEqual(['direction-differs']);
  });

  it('対照で同程度（|Δc| ≥ 0.5|Δ|）の差が出たら外す。境界は外す側', () => {
    expect(judgeMetric('m', [...dayOf('d1', 3, 1.5), ...dayOf('d2', 3)]).reasons).toEqual(['control-similar']);
    expect(judgeMetric('m', [...dayOf('d1', 3, 1.49), ...dayOf('d2', 3)]).verdict).toBe('adopted');
  });

  it('1日分だけなら判定しない（参考としてその日の値は出す）', () => {
    const j = judgeMetric('m', dayOf('d1', 3));
    expect(j.verdict).toBe('insufficient');
    expect(j.reasons).toEqual(['needs-two-days']);
    expect(j.days[0]!.large).toBe(true);
  });

  it('テイクが足りない日があれば判定しない。null の値は数えない', () => {
    const s = [...dayOf('d1', 3), ...takes('d2', 'a', [1, 2]), ...takes('d2', 'b', [5]), { day: 'd2', condition: 'b' as const, values: { m: null } }, ...takes('d2', 'control', [1])];
    expect(judgeMetric('m', s).reasons).toEqual(['incomplete-day']);
  });

  it('端末のローカル日付で日を分ける', () => {
    expect(localDay('2026-12-17T16:00:00Z', -540)).toBe('2026-12-18'); // 日本時間
    expect(localDay('2026-12-17T16:00:00Z', 0)).toBe('2026-12-17');
  });
});
