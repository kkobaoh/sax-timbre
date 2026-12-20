import { describe, expect, it } from 'vitest';
import { judgeHeadroom, PeakHold, peakDbfs, peakDbfsOf } from './headroom.ts';

describe('judgeHeadroom', () => {
  it('上限までの余裕で分ける', () => {
    expect(judgeHeadroom(peakDbfs(0.995))).toBe('clipped');
    expect(judgeHeadroom(peakDbfs(0.98))).toBe('tight');
    expect(judgeHeadroom(-6.01)).toBe('ok');
    expect(judgeHeadroom(-5.99)).toBe('tight');
    expect(judgeHeadroom(-34.9)).toBe('ok');
    expect(judgeHeadroom(-35.1)).toBe('quiet');
    expect(judgeHeadroom(-50.1)).toBe('silent');
    expect(judgeHeadroom(peakDbfs(0))).toBe('silent');
  });
});

describe('peakDbfsOf', () => {
  it('区間の最大絶対値の dBFS', () => {
    const x = Float32Array.from([0.1, -0.5, 0.25, 0.9]);
    expect(peakDbfsOf(x, 0, 3)).toBeCloseTo(20 * Math.log10(0.5), 6);
    expect(peakDbfsOf(x, 0, 99)).toBeCloseTo(20 * Math.log10(0.9), 6);
  });
});

describe('PeakHold', () => {
  it('保持時間を過ぎた大きな音は忘れる', () => {
    const h = new PeakHold(300);
    expect(h.push(100, 0.8)).toBe(0.8);
    expect(h.push(200, 0.1)).toBe(0.8);
    expect(h.push(399, 0.2)).toBe(0.8);
    expect(h.push(400, 0.2)).toBe(0.2);
  });
});
