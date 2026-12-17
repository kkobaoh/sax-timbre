/** 解析用のピッチ列と音量列（05 §5.3） */
import { rmsDb } from '../dsp/rms.ts';
import { yin } from '../dsp/yin.ts';
import type { AnalysisParams } from '../model/params.ts';

export type Track = {
  /** フレームの移動（点） */
  hop: number;
  /** フレームの窓の長さ（点）。フレーム i は [i·hop, i·hop + window) */
  window: number;
  values: (number | null)[];
  /** 最初のフレームの先頭（サンプル位置）。省略時0 */
  offset?: number;
};

type PitchParams = Pick<AnalysisParams, 'yinWindow' | 'hopSec' | 'yinThreshold' | 'minHz' | 'maxHz' | 'maxAperiodicity' | 'minRmsDb'>;

/** 10 ms ごとの基音（Hz）。無効なフレームは null */
export function pitchTrack(x: Float32Array, fs: number, p: PitchParams, from = 0, to = x.length): Track {
  const hop = Math.max(1, Math.round(p.hopSec * fs));
  const maxLag = Math.ceil(fs / p.minHz);
  const span = p.yinWindow + maxLag;
  const values: (number | null)[] = [];
  for (let start = from; start + span <= to; start += hop) {
    if (rmsDb(x, start, p.yinWindow) < p.minRmsDb) {
      values.push(null);
      continue;
    }
    const r = yin(x, fs, start, p.yinWindow, { minHz: p.minHz, maxHz: p.maxHz, threshold: p.yinThreshold });
    values.push(r && r.aperiodicity <= p.maxAperiodicity ? r.hz : null);
  }
  return { hop, window: span, values, offset: from };
}

/** 10 ms ごとの RMS（dBFS）。窓は levelWindow 点 */
export function levelTrack(x: Float32Array, fs: number, p: Pick<AnalysisParams, 'levelWindow' | 'hopSec'>, from = 0, to = x.length): Track {
  const hop = Math.max(1, Math.round(p.hopSec * fs));
  const values: number[] = [];
  for (let start = from; start + p.levelWindow <= to; start += hop) values.push(rmsDb(x, start, p.levelWindow));
  return { hop, window: p.levelWindow, values, offset: from };
}

export function mean(v: number[]): number {
  return v.reduce((a, b) => a + b, 0) / v.length;
}

/** 標準偏差（n−1）。2つ未満なら null */
export function sd(v: number[]): number | null {
  if (v.length < 2) return null;
  const m = mean(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export type TuningSummary = {
  /** 有効フレームの、目標の高さからのずれの平均（セント） */
  offsetCents: number | null;
  /** 同じセント値列の標準偏差 */
  sdCents: number | null;
  validFrames: number;
  totalFrames: number;
};

/** ピッチ列（Hz）を目標の高さからのセントにする */
export function toCents(track: (number | null)[], targetHz: number): (number | null)[] {
  return track.map((f) => (f === null ? null : 1200 * Math.log2(f / targetHz)));
}

export function tuningSummary(centsTrack: (number | null)[]): TuningSummary {
  const v = centsTrack.filter((c): c is number => c !== null);
  return {
    offsetCents: v.length ? mean(v) : null,
    sdCents: sd(v),
    validFrames: v.length,
    totalFrames: centsTrack.length,
  };
}
