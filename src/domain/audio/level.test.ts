import { describe, expect, it } from 'vitest';
import { CLIP_THRESHOLD, MIN_DBFS, measureLevel, toDbfs } from './level.ts';

const sine = (amp: number, n = 4800) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * i) / 48));

describe('measureLevel', () => {
  it('振幅1の正弦波は RMS −3.01 dBFS、ピーク1', () => {
    const l = measureLevel(sine(1));
    expect(l.peak).toBeCloseTo(1, 3);
    expect(l.rmsDb).toBeCloseTo(-3.01, 2);
  });

  it('振幅0.1の正弦波は RMS −23.01 dBFS', () => {
    expect(measureLevel(sine(0.1)).rmsDb).toBeCloseTo(-23.01, 2);
  });

  it('無音は下限の dBFS', () => {
    expect(measureLevel(new Float32Array(128))).toEqual({ peak: 0, rmsDb: MIN_DBFS, clipped: false });
    expect(measureLevel(new Float32Array(0)).rmsDb).toBe(MIN_DBFS);
  });

  it('|x| が 0.99 以上のサンプルが1つでもあれば音割れ（負の側も）', () => {
    const s = new Float32Array(100);
    s[50] = CLIP_THRESHOLD - 0.0001;
    expect(measureLevel(s).clipped).toBe(false);
    s[60] = -CLIP_THRESHOLD;
    expect(measureLevel(s).clipped).toBe(true);
  });
});

describe('toDbfs', () => {
  it('1 は 0 dBFS、0 以下は下限', () => {
    expect(toDbfs(1)).toBe(0);
    expect(toDbfs(0)).toBe(MIN_DBFS);
    expect(toDbfs(1e-9)).toBe(MIN_DBFS);
  });
});
