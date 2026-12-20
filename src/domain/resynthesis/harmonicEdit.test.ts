import { describe, expect, it } from 'vitest';
import { powerSpectrum } from '../dsp/fft.ts';
import { hann } from '../dsp/window.ts';
import { yin } from '../dsp/yin.ts';
import { brightness, harmonicBalanceDb, harmonicEnergies } from '../metrics/harmonics.ts';
import { centsBetween } from '../music/note.ts';
import { harmonicTone } from '../testing/synth.ts';
import { brightnessOfLevels, gainAt, gainsFor, MAX_BOOST_DB, PEAK_LIMIT, reshapeHarmonics, synthesizeHarmonics } from './harmonicEdit.ts';

const fs = 48000;
const f0 = 234.8;
/** 実機の録音（真ん中のソ）に近い倍音のバランス */
const PROFILE = [-18, -1, -16, -11, -23, -19, -20, -30, -29, -26, -20, -23, -29, -23, -36];
const N = 8192;

function rms(x: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! ** 2;
  return Math.sqrt(s / x.length);
}
function peak(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]!));
  return m;
}
/** 中ほどの区間の倍音のエネルギー（dB） */
function energiesDb(x: Float32Array, f: number): number[] {
  const mid = Math.floor(x.length / 2 - N / 2);
  return harmonicEnergies(powerSpectrum(x.subarray(mid, mid + N), N, hann(N)), fs, N, f).map((e) => 10 * Math.log10(e));
}

describe('倍音を変えて聴く（13-listen.md）', () => {
  const tone = harmonicTone({ f0, fs, seconds: 2, amplitudesDb: PROFILE, peak: 0.4, noiseDb: -60, fadeSec: 0.05, seed: 3 });

  it('A：すべて 0 dB なら元の音と同じ', () => {
    const y = reshapeHarmonics(tone, fs, f0, new Array(15).fill(0));
    expect(y).toHaveLength(tone.length);
    let err = 0;
    for (let i = 0; i < y.length; i++) err = Math.max(err, Math.abs(y[i]! - tone[i]!));
    expect(20 * Math.log10(err / peak(tone))).toBeLessThan(-80);
  });

  it('A：第2倍音 +6 dB・第3倍音 −12 dB にすると、その倍音だけが狙いどおり変わる（±0.5 dB）', () => {
    const gains = new Array(15).fill(0);
    gains[1] = 6;
    gains[2] = -12;
    const y = reshapeHarmonics(tone, fs, f0, gains);
    const before = energiesDb(tone, f0);
    const after = energiesDb(y, f0);
    // 音量をそろえるので全体が少し動く。第1倍音を基準にした差で比べる
    const shift = after[0]! - before[0]!;
    gains.forEach((g, i) => expect(Math.abs(after[i]! - before[i]! - shift - g)).toBeLessThan(0.5));
    expect(rms(y)).toBeCloseTo(rms(tone), 5);
    expect(peak(y)).toBeLessThanOrEqual(PEAK_LIMIT);
  });

  it('A：加工後の明るさは、スライダーの値から計算した明るさに近い', () => {
    const levels = [...PROFILE];
    levels[1] = -10;
    levels[8] = -15;
    const { gainsDb } = gainsFor(PROFILE, levels);
    const y = reshapeHarmonics(tone, fs, f0, gainsDb);
    const mid = Math.floor(y.length / 2 - N / 2);
    const measured = brightness(harmonicEnergies(powerSpectrum(y.subarray(mid, mid + N), N, hann(N)), fs, N, f0));
    expect(Math.abs(measured - brightnessOfLevels(levels)) / brightnessOfLevels(levels)).toBeLessThan(0.03);
  });

  it('A：大きくした結果ピークが上限を超えるときは、全体を下げる', () => {
    const loud = harmonicTone({ f0, fs, seconds: 1, amplitudesDb: PROFILE, peak: 0.95 });
    const gains = new Array(15).fill(0);
    gains[0] = 20; // 基音を大きくすると山が高くなる
    const y = reshapeHarmonics(loud, fs, f0, gains);
    expect(peak(y)).toBeLessThanOrEqual(PEAK_LIMIT + 1e-6);
  });

  it('変化の補間：倍音の位置ではその値、間は直線、範囲の外は端の値', () => {
    const g = Array.from({ length: 15 }, (_, i) => i);
    expect(gainAt(0.3, g)).toBe(0);
    expect(gainAt(3, g)).toBe(2);
    expect(gainAt(3.5, g)).toBeCloseTo(2.5, 10);
    expect(gainAt(20, g)).toBe(14);
  });

  it('変化は「目標 − 元」で、元も −60 dB でそろえ、+20 dB を上限にする', () => {
    const orig = [-10, -80, -70, ...new Array(12).fill(-20)];
    const target = [-10, -30, -60, ...new Array(12).fill(-20)];
    const { gainsDb, limited } = gainsFor(orig, target);
    expect(gainsDb[0]).toBe(0);
    expect(gainsDb[1]).toBe(MAX_BOOST_DB); // −60 → −30 は +30 だが +20 まで
    expect(gainsDb[2]).toBe(0); // 元 −70 は −60 とみなす
    expect(limited).toEqual([2]);
  });

  it('B：作った音の倍音バランス・高さ・音量が指定どおり', () => {
    const rmsDbfs = -14;
    const y = synthesizeHarmonics({ f0, fs, levelsDb: PROFILE, rmsDbfs });
    expect(y.length).toBe(3 * fs);
    const e = energiesDb(y, f0);
    const rel = e.map((v) => v - e[1]!);
    PROFILE.forEach((l, i) => expect(Math.abs(rel[i]! - (l - PROFILE[1]!))).toBeLessThan(0.3));
    const p = yin(y, fs, fs, 2048);
    expect(p).not.toBeNull();
    expect(Math.abs(centsBetween(p!.hz, f0))).toBeLessThan(1);
    expect(20 * Math.log10(rms(y.subarray(0.2 * fs, 2.7 * fs)))).toBeCloseTo(rmsDbfs, 1);
    expect(peak(y)).toBeLessThanOrEqual(PEAK_LIMIT);
    // 始めと終わりはなめらかに 0 へ
    expect(Math.abs(y[0]!)).toBeLessThan(1e-6);
    expect(Math.abs(y[y.length - 1]!)).toBeLessThan(1e-3);
  });

  it('B：ナイキスト周波数以上の倍音は含めない', () => {
    const lowFs = 8000;
    const y = synthesizeHarmonics({ f0: 600, fs: lowFs, levelsDb: new Array(15).fill(-10), rmsDbfs: -20, seconds: 1 });
    // 第7倍音（4,200 Hz）以上は含めない：エイリアス（8,000 − 4,200 = 3,800 Hz）が出ない
    const p = powerSpectrum(y.subarray(2000, 2000 + 4096), 4096, hann(4096));
    const at = (hz: number) => p[Math.round((hz * 4096) / lowFs)]!;
    expect(10 * Math.log10(at(3800) / at(3600))).toBeLessThan(-60);
  });

  it('変更後の明るさは 05 §5.2 の式（エネルギー = 10^(dB/10)）', () => {
    expect(brightnessOfLevels(PROFILE)).toBeCloseTo(brightness(PROFILE.map((d) => 10 ** (d / 10))), 12);
    // 元の録音の倍音バランス（合計に対する dB）から計算すると、元の明るさに一致する
    const e = harmonicEnergies(powerSpectrum(tone.subarray(20000, 20000 + N), N, hann(N)), fs, N, f0);
    expect(brightnessOfLevels(harmonicBalanceDb(e))).toBeCloseTo(brightness(e), 10);
  });
});
