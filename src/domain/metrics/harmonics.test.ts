import { describe, expect, it } from 'vitest';
import { powerSpectrum } from '../dsp/fft.ts';
import { hann } from '../dsp/window.ts';
import { harmonicTone } from '../testing/synth.ts';
import { brightness, harmonicBalanceDb, harmonicEnergies } from './harmonics.ts';

describe('倍音', () => {
  it('既知の振幅の倍音を ±1 dB で求める（−40 dB 以上）', () => {
    const fs = 48000, n = 8192, f0 = 234.14;
    const amplitudesDb = [0, -3, -8, -12, -6, -20, -25, -15, -30, -35, -38, -40, -45, -50, -55];
    const x = harmonicTone({ f0, fs, seconds: n / fs + 0.01, amplitudesDb });
    const e = harmonicEnergies(powerSpectrum(x, n, hann(n)), fs, n, f0);
    const rel = e.map((v) => 10 * Math.log10(v / e[0]!));
    amplitudesDb.forEach((a, i) => {
      if (a >= -40) expect(Math.abs(rel[i]! - a)).toBeLessThan(1);
    });
    const h = harmonicBalanceDb(e);
    expect(h).toHaveLength(15);
    expect(Math.max(...h)).toBeLessThan(0);
  });

  it('明るさ：a_n ∝ 1/n は 1/n² より明るく、値は解析的に求めた値', () => {
    const e1 = Array.from({ length: 15 }, (_, i) => (1 / (i + 1)) ** 2);
    const e2 = Array.from({ length: 15 }, (_, i) => (1 / (i + 1) ** 2) ** 2);
    const h15 = Array.from({ length: 15 }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b);
    expect(brightness(e1)).toBeCloseTo(15 / h15, 6);
    expect(brightness(e1)).toBeGreaterThan(brightness(e2));
  });

  it('下限で切る', () => {
    expect(harmonicBalanceDb([1, 0, 1e-12])).toEqual([expect.closeTo(0, 6), -80, -80]);
  });
});
