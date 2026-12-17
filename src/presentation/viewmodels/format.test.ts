import { describe, expect, it } from 'vitest';
import { formatClock, formatDbfs, formatSeconds, meterFraction } from './format.ts';

describe('表示の書式', () => {
  it('経過秒', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(16.9)).toBe('0:16');
    expect(formatClock(60)).toBe('1:00');
  });
  it('長さ', () => {
    expect(formatSeconds(4.04)).toBe('4.0 秒');
  });
  it('dBFS', () => {
    expect(formatDbfs(-17.6)).toBe('−18 dBFS');
    expect(formatDbfs(0)).toBe('0 dBFS');
  });
  it('メーターの長さ', () => {
    expect(meterFraction(-120)).toBe(0);
    expect(meterFraction(-30)).toBe(0.5);
    expect(meterFraction(3)).toBe(1);
  });
});
