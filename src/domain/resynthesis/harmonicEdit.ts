/** 倍音を変えて聴く（13-listen.md）：A 録音の加工、B 倍音からの合成、変更後の明るさ */
import { fft } from '../dsp/fft.ts';
import { brightness, HARMONIC_COUNT } from '../metrics/harmonics.ts';

/** スライダーの範囲（全倍音の合計に対する dB） */
export const LEVEL_MIN_DB = -60;
export const LEVEL_MAX_DB = 0;
/** 加工で大きくできる上限（元が小さい倍音は雑音も一緒に大きくなるため） */
export const MAX_BOOST_DB = 20;
/** ピークの上限（音割れを防ぐ） */
export const PEAK_LIMIT = 0.98;

const FRAME = 4096;
const HOP = 1024;
/** 周期形のハン窓を分解と合成の両方にかけ、移動が窓の1/4のとき、重ね合わせの和は 1.5 */
const OLA_SUM = 1.5;

export function clampLevel(db: number): number {
  return Math.min(LEVEL_MAX_DB, Math.max(LEVEL_MIN_DB, db));
}

/** 倍音ごとの変化（dB）= 目標 − 元（元も下限をそろえる）。上限 MAX_BOOST_DB */
export function gainsFor(originalDb: number[], targetDb: number[]): { gainsDb: number[]; limited: number[] } {
  const limited: number[] = [];
  const gainsDb = originalDb.map((o, i) => {
    const g = clampLevel(targetDb[i] ?? o) - clampLevel(o);
    if (g > MAX_BOOST_DB) {
      limited.push(i + 1);
      return MAX_BOOST_DB;
    }
    return g;
  });
  return { gainsDb, limited };
}

/** 倍音の大きさ（dB）から明るさ（05 §5.2 の式） */
export function brightnessOfLevels(levelsDb: number[]): number {
  return brightness(levelsDb.map((d) => 10 ** (d / 10)));
}

/** 倍音番号 h（= f / f0）での変化（dB）。両隣の倍音の値を直線補間する */
export function gainAt(h: number, gainsDb: number[]): number {
  const n = gainsDb.length;
  if (h <= 1) return gainsDb[0]!;
  if (h >= n) return gainsDb[n - 1]!;
  const lo = Math.floor(h);
  const t = h - lo;
  return gainsDb[lo - 1]! * (1 - t) + gainsDb[lo]! * t;
}

function periodicHann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

function rms(x: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! ** 2;
  return x.length ? Math.sqrt(s / x.length) : 0;
}

/** RMS を target にそろえ、ピークが上限を超えるなら全体を下げる */
function normalize(y: Float64Array, targetRms: number): Float32Array {
  const r = rms(y);
  let scale = r > 0 ? targetRms / r : 0;
  let peak = 0;
  for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]!));
  if (peak * scale > PEAK_LIMIT) scale = PEAK_LIMIT / peak;
  const out = new Float32Array(y.length);
  for (let i = 0; i < y.length; i++) out[i] = y[i]! * scale;
  return out;
}

/**
 * A：録音を加工する（13 §13.2）。倍音ごとの変化 gainsDb（第1倍音から）を、周波数ごとの音量の変化にして掛ける。
 * 加工後の RMS は加工前にそろえる
 */
export function reshapeHarmonics(samples: Float32Array, fs: number, f0: number, gainsDb: number[]): Float32Array {
  const len = samples.length;
  const padded = new Float64Array(len + 2 * FRAME);
  for (let i = 0; i < len; i++) padded[FRAME + i] = samples[i]!;
  const out = new Float64Array(padded.length);
  const w = periodicHann(FRAME);
  // 周波数ビンごとの倍率（f0 は一定なので最初に1回だけ求める）
  const gain = new Float64Array(FRAME / 2 + 1);
  for (let k = 0; k <= FRAME / 2; k++) gain[k] = 10 ** (gainAt((k * fs) / FRAME / f0, gainsDb) / 20);
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  for (let start = 0; start + FRAME <= padded.length; start += HOP) {
    for (let i = 0; i < FRAME; i++) {
      re[i] = padded[start + i]! * w[i]!;
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k <= FRAME / 2; k++) {
      const g = gain[k]!;
      re[k] = re[k]! * g;
      im[k] = im[k]! * g;
      if (k > 0 && k < FRAME / 2) {
        // 実数の信号のまま戻すため、負の周波数側も同じ倍率にする
        re[FRAME - k] = re[FRAME - k]! * g;
        im[FRAME - k] = im[FRAME - k]! * g;
      }
    }
    fft(re, im, true);
    for (let i = 0; i < FRAME; i++) out[start + i] = out[start + i]! + (re[i]! * w[i]!) / OLA_SUM;
  }
  return normalize(out.subarray(FRAME, FRAME + len), rms(samples));
}

export type SynthSpec = {
  f0: number;
  fs: number;
  /** 第1倍音から順の大きさ（dB） */
  levelsDb: number[];
  /** 目標の RMS（dBFS） */
  rmsDbfs: number;
  seconds?: number;
};

export const SYNTH_SECONDS = 3;
const ATTACK_SEC = 0.08;
const RELEASE_SEC = 0.2;

/** B：倍音から音を作り直す（13 §13.3） */
export function synthesizeHarmonics(s: SynthSpec): Float32Array {
  const n = Math.round((s.seconds ?? SYNTH_SECONDS) * s.fs);
  const count = Math.min(s.levelsDb.length, HARMONIC_COUNT);
  const parts: { w: number; a: number; phi: number }[] = [];
  for (let h = 1; h <= count; h++) {
    if (h * s.f0 >= s.fs / 2) break;
    parts.push({ w: (2 * Math.PI * h * s.f0) / s.fs, a: 10 ** (s.levelsDb[h - 1]! / 20), phi: (Math.PI * h * h) / count });
  }
  const y = new Float64Array(n);
  const attack = ATTACK_SEC * s.fs;
  const release = RELEASE_SEC * s.fs;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const p of parts) v += p.a * Math.sin(p.w * i + p.phi);
    const env = i < attack ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attack) : n - 1 - i < release ? 0.5 - 0.5 * Math.cos((Math.PI * (n - 1 - i)) / release) : 1;
    y[i] = v * env;
  }
  // RMS は一定の区間（なめらかにつなぐ部分を除く）で合わせる
  const steady = y.subarray(Math.ceil(attack), Math.max(Math.ceil(attack) + 1, n - Math.ceil(release)));
  const target = 10 ** (s.rmsDbfs / 20);
  const r = rms(steady);
  const tmp = new Float64Array(y.length);
  for (let i = 0; i < n; i++) tmp[i] = r > 0 ? (y[i]! * target) / r : 0;
  return normalize(tmp, rms(tmp));
}
