/** 上限（0 dBFS）までの余裕の判定（04 §4.3）。試し吹きと、録音ごとの記録に使う */
import { CLIP_THRESHOLD, toDbfs } from './level.ts';

/** これより余裕が小さいと「ぎりぎり」（ff やアクセントで割れうる） */
export const TIGHT_HEADROOM_DB = 6;
/** ピークがこれ未満なら「小さすぎ」（区切りや息の成分の精度が落ちる） */
export const QUIET_PEAK_DBFS = -35;
/** ピークがこれ未満なら吹いていないとみなし、判定しない */
export const SILENT_PEAK_DBFS = -50;

export type HeadroomVerdict = 'clipped' | 'tight' | 'ok' | 'quiet' | 'silent';

/** ピーク（0〜1 の最大絶対値）を dBFS に。上限までの余裕はこの値の符号を反転したもの */
export function peakDbfs(peak: number): number {
  return toDbfs(peak);
}

export function judgeHeadroom(peakDb: number): HeadroomVerdict {
  if (peakDb >= toDbfs(CLIP_THRESHOLD)) return 'clipped';
  if (peakDb > -TIGHT_HEADROOM_DB) return 'tight';
  if (peakDb < SILENT_PEAK_DBFS) return 'silent';
  if (peakDb < QUIET_PEAK_DBFS) return 'quiet';
  return 'ok';
}

/** 区間 [start, end) の最大絶対値の dBFS */
export function peakDbfsOf(x: Float32Array, start: number, end: number): number {
  let peak = 0;
  for (let i = Math.max(0, start); i < Math.min(x.length, end); i++) {
    const a = Math.abs(x[i]!);
    if (a > peak) peak = a;
  }
  return toDbfs(peak);
}

/** 直近の一定時間の最大ピーク（試し吹きで「いちばん大きかった音」を読めるように保持する） */
export class PeakHold {
  private readonly holdFrames: number;
  private items: { end: number; peak: number }[] = [];

  constructor(holdFrames: number) {
    this.holdFrames = holdFrames;
  }

  /** チャンクの終わりのフレーム番号とピークを入れ、直近の最大ピークを返す */
  push(endFrame: number, peak: number): number {
    this.items.push({ end: endFrame, peak });
    this.items = this.items.filter((it) => endFrame - it.end < this.holdFrames);
    return this.items.reduce((m, it) => Math.max(m, it.peak), 0);
  }

  reset(): void {
    this.items = [];
  }
}
