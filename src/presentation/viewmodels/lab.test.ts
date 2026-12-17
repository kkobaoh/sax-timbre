import { describe, expect, it } from 'vitest';
import type { MetricJudgement } from '../../domain/validation/adoption.ts';
import { axisRange, differsFromOfficial, verdictReasons } from './lab.ts';

const j = (verdict: MetricJudgement['verdict'], reasons: MetricJudgement['reasons'] = []): MetricJudgement => ({ metric: 'm', days: [], verdict, reasons });

describe('検証ラボの表示', () => {
  it('理由の文言', () => {
    expect(verdictReasons(j('rejected', ['small-difference', 'control-similar']))).toBe('AとBの差が、ばらつきの2倍を超えない日があります／休憩の前後（対照）でも同程度の差が出ています');
  });
  it('正式な値と判定が違えば印', () => {
    expect(differsFromOfficial(j('adopted'), j('rejected'))).toBe(true);
    expect(differsFromOfficial(j('adopted'), j('adopted'))).toBe(false);
    expect(differsFromOfficial(j('adopted'), undefined)).toBe(false);
  });
  it('軸の範囲', () => {
    expect(axisRange([0, 10])).toEqual({ min: -1, max: 11 });
    expect(axisRange([5])).toEqual({ min: 3.8, max: 6.2 });
  });
});
