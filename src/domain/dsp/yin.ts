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

export type YinResult = {
  hz: number;
  /** 非周期性（その谷での正規化差分の値。0に近いほど周期的） */
  aperiodicity: number;
};

/**
 * x[start, start + window + maxLag) を使って推定する。届かなければ null。
 * window は積分窓の長さ。
 */
export function yin(x: ArrayLike<number>, fs: number, start: number, window: number, p: YinParams = DEFAULT_YIN): YinResult | null {
  const maxLag = Math.min(Math.ceil(fs / p.minHz), window);
  const minLag = Math.max(2, Math.floor(fs / p.maxHz));
  const total = window + maxLag;
  if (start < 0 || start + total > x.length) return null;

  // r(τ) = Σ_{j<window} x[j]·x[j+τ] をFFTで求める
  const n = nextPow2(total + window);
  const ar = new Float64Array(n), ai = new Float64Array(n);
  const br = new Float64Array(n), bi = new Float64Array(n);
  for (let i = 0; i < window; i++) ar[i] = x[start + i]!;
  for (let i = 0; i < total; i++) br[i] = x[start + i]!;
  fft(ar, ai);
  fft(br, bi);
  // conj(A)·B
  for (let k = 0; k < n; k++) {
    const re = ar[k]! * br[k]! + ai[k]! * bi[k]!;
    const im = ar[k]! * bi[k]! - ai[k]! * br[k]!;
    ar[k] = re;
    ai[k] = im;
  }
  fft(ar, ai, true);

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
