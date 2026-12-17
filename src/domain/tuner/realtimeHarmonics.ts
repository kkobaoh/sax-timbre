/** リアルタイム倍音（04 §4.6） */
import { powerSpectrum } from '../dsp/fft.ts';
import { hann } from '../dsp/window.ts';
import { HARMONIC_COUNT, harmonicEnergies } from '../metrics/harmonics.ts';

export const REALTIME_FFT = 8192;

export class RealtimeHarmonics {
  private readonly ring = new Float32Array(REALTIME_FFT);
  private filled = 0;
  private readonly history: number[][] = [];

  private readonly opts: { smoothing: number; floorDb: number; bandwidth: number };

  constructor(opts = { smoothing: 3, floorDb: -60, bandwidth: 0.2 }) {
    this.opts = opts;
  }

  /** 届いた音声を溜める（計算はしない） */
  append(samples: Float32Array): void {
    const n = REALTIME_FFT;
    if (samples.length >= n) {
      this.ring.set(samples.subarray(samples.length - n));
    } else {
      this.ring.copyWithin(0, samples.length);
      this.ring.set(samples, n - samples.length);
    }
    this.filled = Math.min(n, this.filled + samples.length);
  }

  /** 直近8192点の倍音（全倍音合計に対する dB、下限で切る）。基音が無効なら履歴を捨てて null */
  compute(f0: number | null, fs: number): number[] | null {
    if (f0 === null || this.filled < REALTIME_FFT) {
      this.history.length = 0;
      return null;
    }
    const p = powerSpectrum(this.ring, REALTIME_FFT, hann(REALTIME_FFT));
    this.history.push(harmonicEnergies(p, fs, REALTIME_FFT, f0, this.opts.bandwidth));
    if (this.history.length > this.opts.smoothing) this.history.shift();
    const avg = Array.from({ length: HARMONIC_COUNT }, (_, i) => this.history.reduce((a, h) => a + h[i]!, 0) / this.history.length);
    const total = avg.reduce((a, b) => a + b, 0);
    return avg.map((e) => (total > 0 && e > 0 ? Math.max(this.opts.floorDb, 10 * Math.log10(e / total)) : this.opts.floorDb));
  }
}
