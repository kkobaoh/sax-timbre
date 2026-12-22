/**
 * YIN による基音の推定（04 §4.5、05 §5.3）。
 * 差分関数はFFTによる相互相関で求める（10 ms ごとに計算しても速いように）。
 */
import { fft, nextPow2 } from './fft.ts';

export type YinParams = {
  minHz: number;
  maxHz: number;
  /** 累積平均正規化差分がこの値を下回る最初の谷を採る */
  threshold: number;
};

export const DEFAULT_YIN: YinParams = { minHz: 100, maxHz: 1000, threshold: 0.15 };

/**
 * 1オクターブ下の確かめ：選んだ周期の2倍の位置の谷が、選んだ谷のこの割合より深ければ2倍の周期を採る。
 * 基音がとても弱いと、半分の周期（1オクターブ上）の谷がしきい値を下回り、最初の谷として選ばれてしまう。
 * そのとき本当の周期の谷はずっと深い（実機の録音で 0.08〜0.2 に対して 0.001〜0.004）。
 * 本当に1オクターブ上の音なら2倍の位置の谷も同じくらいの深さなので、採り直さない
 */
export const SUB_OCTAVE_RATIO = 0.2;
/**
 * 選んだ谷がこれより深ければ、すでに周期として確かなので確かめない。
 * 雑音の少ない音では谷がどれもほぼ0になり、わずかな差の比で1オクターブ下を採ってしまうため
 */
export const SUB_OCTAVE_MIN_DEPTH = 0.02;

export type YinResult = {
  hz: number;
  /** 非周期性（その谷での正規化差分の値。0に近いほど周期的） */
  aperiodicity: number;
};

/**
 * x[start, start + window + maxLag) を使って推定する。届かなければ null。
 * window は積分窓の長さ。
 */
const bufferCache = new Map<number, { re: Float64Array; im: Float64Array; cr: Float64Array; ci: Float64Array }>();
function buffers(n: number) {
  let b = bufferCache.get(n);
  if (!b) {
    b = { re: new Float64Array(n), im: new Float64Array(n), cr: new Float64Array(n), ci: new Float64Array(n) };
    bufferCache.set(n, b);
  }
  return b;
}

export function yin(x: ArrayLike<number>, fs: number, start: number, window: number, p: YinParams = DEFAULT_YIN): YinResult | null {
  const maxLag = Math.min(Math.ceil(fs / p.minHz), window);
  const minLag = Math.max(2, Math.floor(fs / p.maxHz));
  const total = window + maxLag;
  if (start < 0 || start + total > x.length) return null;

  // r(τ) = Σ_{j<window} x[j]·x[j+τ] をFFTで求める。
  // 使うのは τ ≥ 0 だけで j+τ < total なので、長さ total 以上なら循環の折り返しは起きない
  const n = nextPow2(total);
  const { re, im } = buffers(n);
  // 2つの実数列を1回の複素FFTで変換する：z = a + i·b
  for (let i = 0; i < n; i++) {
    re[i] = i < window ? x[start + i]! : 0;
    im[i] = i < total ? x[start + i]! : 0;
  }
  fft(re, im);
  // A[k] = (Z[k] + conj(Z[n−k]))/2、B[k] = (Z[k] − conj(Z[n−k]))/(2i)。C = conj(A)·B
  const cr = buffers(n).cr, ci = buffers(n).ci;
  for (let k = 0; k < n; k++) {
    const j = (n - k) & (n - 1);
    const zr = re[k]!, zi = im[k]!, wr = re[j]!, wi = -im[j]!;
    const ar = (zr + wr) / 2, ai = (zi + wi) / 2;
    const br = (zi - wi) / 2, bi = -(zr - wr) / 2;
    cr[k] = ar * br + ai * bi;
    ci[k] = ar * bi - ai * br;
  }
  fft(cr, ci, true);
  const ar = cr;

  // 窓のエネルギー e(τ) = Σ_{j<window} x[j+τ]²（累積和）
  const cum = new Float64Array(total + 1);
  for (let i = 0; i < total; i++) cum[i + 1] = cum[i]! + x[start + i]! ** 2;
  const e0 = cum[window]!;
  if (e0 <= 0) return null;

  const d = new Float64Array(maxLag + 2);
  const dn = new Float64Array(maxLag + 2);
  dn[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxLag + 1 && tau + window <= total; tau++) {
    const et = cum[tau + window]! - cum[tau]!;
    d[tau] = Math.max(0, e0 + et - 2 * ar[tau]!);
    running += d[tau]!;
    dn[tau] = running > 0 ? (d[tau]! * tau) / running : 1;
  }
  const last = Math.min(maxLag, total - window - 1);

  let tau = -1;
  for (let t = minLag; t <= last; t++) {
    if (dn[t]! < p.threshold) {
      while (t + 1 <= last && dn[t + 1]! < dn[t]!) t++;
      tau = t;
      break;
    }
  }
  if (tau > 0) tau = subOctave(dn, tau, last);
  if (tau < 0) {
    // しきい値を下回る谷がなければ最小値（非周期性が高い推定として返す）
    tau = minLag;
    for (let t = minLag + 1; t <= last; t++) if (dn[t]! < dn[tau]!) tau = t;
  }
  let shift = 0;
  if (tau > 1 && tau < last) {
    const y0 = dn[tau - 1]!, y1 = dn[tau]!, y2 = dn[tau + 1]!;
    const denom = y0 - 2 * y1 + y2;
    if (denom > 0) shift = Math.max(-1, Math.min(1, (y0 - y2) / (2 * denom)));
  }
  return { hz: fs / (tau + shift), aperiodicity: dn[tau]! };
}

/** 谷の深さを放物線で補間した値（整数の遅れと本当の周期のずれで谷が浅く見えるのを除く） */
function dipDepth(dn: Float64Array, t: number, last: number): number {
  if (t < 1 || t >= last) return dn[t]!;
  const y0 = dn[t - 1]!, y1 = dn[t]!, y2 = dn[t + 1]!;
  const denom = y0 - 2 * y1 + y2;
  return denom > 0 ? Math.max(0, y1 - (y0 - y2) ** 2 / (8 * denom)) : y1;
}

/** 2倍の周期の近く（±8%）で最も深い谷が、tau の谷より十分に深ければそちらを返す */
function subOctave(dn: Float64Array, tau: number, last: number): number {
  const chosen = dipDepth(dn, tau, last);
  if (chosen < SUB_OCTAVE_MIN_DEPTH) return tau;
  const center = 2 * tau;
  const r = Math.max(2, Math.round(tau * 0.08));
  const lo = Math.max(tau + 1, center - r);
  const hi = Math.min(last, center + r);
  if (lo > hi) return tau;
  let best = lo;
  for (let t = lo + 1; t <= hi; t++) if (dn[t]! < dn[best]!) best = t;
  // 探した範囲の端が最小なら谷ではない（まだ下り坂の途中）
  if ((best === lo && lo > 1 && dn[lo - 1]! < dn[lo]!) || (best === hi && hi < last && dn[hi + 1]! < dn[hi]!)) return tau;
  return dipDepth(dn, best, last) < SUB_OCTAVE_RATIO * chosen ? best : tau;
}
