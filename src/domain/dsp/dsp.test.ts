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
