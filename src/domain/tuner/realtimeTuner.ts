/** リアルタイムのチューナー（04 §4.5） */
import { centsBetween, midiToHz } from '../music/note.ts';
import { labelForConcert, type NoteLabel } from '../music/noteName.ts';
import { rmsDb } from '../dsp/rms.ts';
import { DEFAULT_YIN, yin, type YinParams } from '../dsp/yin.ts';

export type TunerParams = YinParams & {
  /** これ未満の RMS（dBFS）は無効 */
  minRmsDb: number;
  /** これを超える非周期性は無効 */
  maxAperiodicity: number;
  /** 中央値をとる有効な推定値の数 */
  medianOf: number;
};

export const DEFAULT_TUNER: TunerParams = { ...DEFAULT_YIN, minRmsDb: -50, maxAperiodicity: 0.2, medianOf: 5 };

export type Judgement = 'in-tune' | 'slightly-high' | 'slightly-low' | 'high' | 'low';

export type TunerReading = {
  hz: number;
  /** 最も近い半音（実音のMIDI番号） */
  concertMidi: number;
  label: NoteLabel;
  /** 最も近い半音からのずれ */
  cents: number;
  judgement: Judgement;
};

export function judge(cents: number): Judgement {
  const a = Math.round(Math.abs(cents) * 1000) / 1000; // 浮動小数の誤差で境界がずれないように
  if (a <= 10) return 'in-tune';
  if (a <= 20) return cents > 0 ? 'slightly-high' : 'slightly-low';
  return cents > 0 ? 'high' : 'low';
}

export function readingFor(hz: number, a4Hz: number): TunerReading {
  const midi = Math.round(69 + 12 * Math.log2(hz / a4Hz));
  const cents = centsBetween(hz, midiToHz(midi, a4Hz));
  return { hz, concertMidi: midi, label: labelForConcert(midi), cents, judgement: judge(cents) };
}

export const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** チャンク（4096点）ごとに推定し、直近の有効値の中央値を返す。無効になったら履歴を捨てて null */
export class RealtimeTuner {
  private readonly recent: number[] = [];

  private readonly params: TunerParams;

  constructor(params: TunerParams = DEFAULT_TUNER) {
    this.params = params;
  }

  /** 中央値の周波数。無効なら null */
  push(chunk: Float32Array, fs: number): number | null {
    const p = this.params;
    const win = chunk.length - Math.ceil(fs / p.minHz);
    const r = rmsDb(chunk) < p.minRmsDb || win <= 0 ? null : yin(chunk, fs, 0, win, p);
    if (!r || r.aperiodicity > p.maxAperiodicity) {
      this.recent.length = 0;
      return null;
    }
    this.recent.push(r.hz);
    if (this.recent.length > p.medianOf) this.recent.shift();
    return median(this.recent);
  }

  reset(): void {
    this.recent.length = 0;
  }
}
