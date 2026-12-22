import { describe, expect, it } from 'vitest';
import { cents, harmonicTone } from '../testing/synth.ts';
import { fft, powerSpectrum } from './fft.ts';
import { hann } from './window.ts';
import { yin } from './yin.ts';

describe('FFT', () => {
  it('正弦波のエネルギーが該当ビンに集まる', () => {
    const n = 1024;
    const x = Float64Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * 10 * i) / n));
    const p = powerSpectrum(x, n);
    expect(p[10]).toBeCloseTo((n / 2) ** 2, 3);
    expect(p[11]).toBeLessThan(1e-9);
  });

  it('逆変換で元に戻る', () => {
    const re = Float64Array.from({ length: 64 }, (_, i) => Math.sin(i) + i / 10);
    const im = new Float64Array(64);
    const orig = re.slice();
    fft(re, im);
    fft(re, im, true);
    for (let i = 0; i < 64; i++) expect(re[i]).toBeCloseTo(orig[i]!, 10);
  });

  it('ハン窓の両端は0、中央は1', () => {
    const w = hann(9);
    expect(w[0]).toBe(0);
    expect(w[4]).toBeCloseTo(1);
  });
});

describe('YIN', () => {
  const fsList = [44100, 48000];
  it.each(fsList)('100〜1,000 Hz の範囲で ±1セント（fs=%i）', (fs) => {
    for (const f0 of [100.5, 174.6, 234.14, 523.3, 987.8]) {
      const x = harmonicTone({ f0, fs, seconds: 0.2, noiseDb: -60 });
      const r = yin(x, fs, 1000, 2048)!;
      expect(Math.abs(cents(r.hz, f0))).toBeLessThan(1);
      expect(r.aperiodicity).toBeLessThan(0.15);
    }
  });

  it('第2倍音が基音より強くてもオクターブを誤らない', () => {
    const fs = 48000;
    const f0 = 234.14;
    const x = harmonicTone({ f0, fs, seconds: 0.2, amplitudesDb: [-12, 0, -6, -10, -14, -18] });
    expect(Math.abs(cents(yin(x, fs, 0, 2048)!.hz, f0))).toBeLessThan(1);
  });

  // 実機の録音（真ん中のソ、基音が第2倍音より約17 dB弱い）で、6割のフレームが1オクターブ上と判定された倍音のバランス
  const WEAK_FUNDAMENTAL_DB = [-18, -1, -16, -11, -23, -19, -20, -30, -29, -26, -20, -23, -29, -23, -36];

  it.each(fsList)('基音がとても弱くても（−17 dB）1オクターブ上と判定しない（fs=%i）', (fs) => {
    const f0 = 234.8;
    for (const seed of [1, 2, 3]) {
      const x = harmonicTone({ f0, fs, seconds: 0.2, amplitudesDb: WEAK_FUNDAMENTAL_DB, noiseDb: -50, seed, phases: [0, seed, 2 * seed, 0.5, 1, 1.5, 2, 2.5, 3, 0, 1, 2, 3, 4, 5] });
      for (const start of [0, 1500, 3000]) expect(Math.abs(cents(yin(x, fs, start, 2048)!.hz, f0))).toBeLessThan(2);
    }
  });

  it('本当に1オクターブ上の音は、そのまま1オクターブ上と判定する', () => {
    const fs = 48000;
    for (const f0 of [469.6, 523.3, 880]) {
      const x = harmonicTone({ f0, fs, seconds: 0.2, amplitudesDb: [0, -4, -10, -14, -18, -22], noiseDb: -50 });
      expect(Math.abs(cents(yin(x, fs, 0, 2048)!.hz, f0))).toBeLessThan(2);
    }
  });

  it.each(fsList)('雑音がほとんどない高い音でも、1オクターブ下と判定しない（fs=%i）', (fs) => {
    for (let f0 = 500; f0 <= 560; f0 += 1.3) {
      for (const noiseDb of [undefined, -90, -70]) {
        const x = harmonicTone({ f0, fs, seconds: 0.2, amplitudesDb: Array.from({ length: 15 }, (_, i) => -3 * i), noiseDb });
        expect(Math.abs(cents(yin(x, fs, 0, 2048)!.hz, f0))).toBeLessThan(3);
      }
    }
  });

  it('ノイズだけなら非周期性が高い', () => {
    const fs = 48000;
    let s = 7;
    const x = Float32Array.from({ length: 4096 }, () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return (s / 2147483648) * 2 - 1;
    });
    expect(yin(x, fs, 0, 2048)!.aperiodicity).toBeGreaterThan(0.2);
  });

  it('無音や足りない長さなら null', () => {
    expect(yin(new Float32Array(4096), 48000, 0, 2048)).toBeNull();
    expect(yin(new Float32Array(2100), 48000, 0, 2048)).toBeNull();
  });
});
