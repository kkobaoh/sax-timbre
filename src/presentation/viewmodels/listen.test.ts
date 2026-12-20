import { describe, expect, it } from 'vitest';
import type { AnalysisResult, TakeMetrics } from '../../domain/model/analysis.ts';
import { initialLevels, listenableTakes, listenView } from './listen.ts';

const H = [-17.6, -1.2, -15.8, -11.4, -23, -19, -20, -30, -29, -26, -20, -23, -29, -23, -72];
const take = (i: number, extra: Partial<TakeMetrics> = {}) =>
  ({ takeIndex: i, f0Hz: 235, harmonicsDb: H, brightness: 4.59, meanLevelDbfs: -12, take: { start: 0, end: 100 }, ...extra }) as TakeMetrics;

describe('倍音を変えて聴く（表示）', () => {
  it('高さが決まったテイクだけを元にできる', () => {
    const a = { takes: [take(0, { f0Hz: null }), take(1), take(2)] } as unknown as AnalysisResult;
    expect(listenableTakes(a).map((t) => t.takeIndex)).toEqual([1, 2]);
  });

  it('初期値はテイクの倍音バランスを 1 dB 刻みにし、−60 dB 未満は −60', () => {
    expect(initialLevels(take(0)).slice(0, 3)).toEqual([-18, -1, -16]);
    expect(initialLevels(take(0))[14]).toBe(-60);
  });

  it('変えていなければ、変化は 0 dB・明るさは元と同じ・「元に戻す」は不要', () => {
    const v = listenView(take(0), initialLevels(take(0)));
    expect(v.gainsDb.every((g) => g === 0)).toBe(true);
    expect(v.brightness).toEqual({ original: '4.59', edited: '4.59' });
    expect(v.changed).toBe(false);
    expect(v.rows.every((r) => r.original === null)).toBe(true);
  });

  it('高い倍音を大きくすると明るくなり、変えた行に元の値を添える', () => {
    const levels = initialLevels(take(0));
    levels[9] = -6;
    const v = listenView(take(0), levels);
    expect(Number(v.brightness.edited)).toBeGreaterThan(4.59);
    expect(v.rows[9]).toMatchObject({ text: '−6 dB', original: '元 −26 dB' });
    expect(v.gainsDb[9]).toBe(20);
    expect(v.changed).toBe(true);
    expect(v.limitNote).toBeNull();
  });

  it('+20 dB を超えて大きくした倍音は注記する', () => {
    const levels = initialLevels(take(0));
    levels[14] = -20; // −60 → −20 は +40
    const v = listenView(take(0), levels);
    expect(v.gainsDb[14]).toBe(20);
    expect(v.limitNote).toContain('第15倍音');
  });
});
