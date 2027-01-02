/**
 * 区切り（04 §4.4、F-05）。サンプル列を順に受け取り、テイクの始まりと終わりを返す。
 * 収録中の数え上げと、保存済みの音声全体の区切り直し（検証ラボ）の両方に使う。
 */
import { MIN_DBFS, toDbfs } from '../audio/level.ts';
import type { SegmentationParams } from '../model/params.ts';

export type Take = { start: number; end: number };

export type SegmentEvent =
  | { type: 'take-started'; start: number }
  | { type: 'take-ended'; take: Take; counted: boolean };

export function clampBackground(db: number, p: SegmentationParams): number {
  return Math.min(p.backgroundMaxDb, Math.max(p.backgroundMinDb, db));
}

/** フレーム（frameSec）ごとの RMS（dBFS） */
export function frameLevels(x: Float32Array, fs: number, frameSec: number): number[] {
  const n = Math.max(1, Math.round(frameSec * fs));
  const out: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let s = 0;
    for (let k = i; k < i + n; k++) s += x[k]! * x[k]!;
    out.push(toDbfs(Math.sqrt(s / n)));
  }
  return out;
}

export function percentile(v: number[], p: number): number {
  if (v.length === 0) return MIN_DBFS;
  const s = [...v].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[idx]!;
}

/** 背景音のレベル（D6）：録音開始直前のフレームの中央値。なければ収録全体の10パーセンタイル */
export function backgroundLevel(
  p: SegmentationParams,
  preRollFrameLevels: number[] | null,
  wholeFrameLevels: () => number[],
): number {
  if (p.background === 'pre-roll' && preRollFrameLevels && preRollFrameLevels.length >= 10) {
    return clampBackground(percentile(preRollFrameLevels, 50), p);
  }
  return clampBackground(percentile(wholeFrameLevels(), p.backgroundPercentile), p);
}

export class Segmenter {
  private readonly frame: number;
  private threshold: number;
  private readonly params: SegmentationParams;
  /** 吹いていない間に背景音を測り直す（ロングトーン用の画面、15 §15.3） */
  private readonly remeasures: boolean;
  /** 吹いていない間の、しきい値より小さいフレーム（直近1秒） */
  private idle: number[] = [];
  private readonly onsetFrames: number;
  private readonly offsetFrames: number;
  private readonly minTake: number;
  private acc = 0;
  private accN = 0;
  private pos = 0; // 次のフレームの先頭のサンプル位置
  private aboveRun = 0;
  private aboveStart = 0;
  private belowRun = 0;
  private belowStart = 0;
  private inTake = false;
  private takeStart = 0;
  private readonly counted: Take[] = [];

  constructor(fs: number, p: SegmentationParams, backgroundDb: number, opts: { remeasureBackground?: boolean } = {}) {
    this.remeasures = opts.remeasureBackground ?? false;
    this.frame = Math.max(1, Math.round(p.frameSec * fs));
    this.params = p;
    this.threshold = backgroundDb + p.aboveBackgroundDb;
    this.onsetFrames = Math.max(1, Math.round(p.onsetHoldSec / p.frameSec));
    this.offsetFrames = Math.max(1, Math.round(p.offsetHoldSec / p.frameSec));
    this.minTake = Math.round(p.minTakeSec * fs);
  }

  get takes(): readonly Take[] {
    return this.counted;
  }

  get thresholdDb(): number {
    return this.threshold;
  }

  /** 今テイクの途中か（始まりは確定し、終わりはまだ） */
  get currentTakeStart(): number | null {
    return this.inTake ? this.takeStart : null;
  }

  /** samples は前回の続き（位置0から通しで数える） */
  push(samples: Float32Array): SegmentEvent[] {
    const events: SegmentEvent[] = [];
    for (const x of samples) {
      this.acc += x * x;
      this.accN++;
      if (this.accN === this.frame) {
        this.frameDone(toDbfs(Math.sqrt(this.acc / this.frame)), events);
        this.pos += this.frame;
        this.acc = 0;
        this.accN = 0;
      }
    }
    return events;
  }

  /** 収録の終わり。テイクの途中なら、そこで終わったものとする */
  finish(totalSamples: number): SegmentEvent[] {
    if (!this.inTake) return [];
    const end = this.belowRun > 0 ? this.belowStart : totalSamples;
    return [this.endTake(end)];
  }

  private frameDone(db: number, events: SegmentEvent[]): void {
    const above = db >= this.threshold;
    if (!this.inTake) {
      if (above) {
        if (this.aboveRun === 0) this.aboveStart = this.pos;
        this.aboveRun++;
        if (this.aboveRun >= this.onsetFrames) {
          this.inTake = true;
          this.takeStart = this.aboveStart;
          this.belowRun = 0;
          events.push({ type: 'take-started', start: this.takeStart });
        }
      } else {
        this.aboveRun = 0;
        if (this.remeasures) this.remeasure(db);
      }
      return;
    }
    if (!above) {
      if (this.belowRun === 0) this.belowStart = this.pos;
      this.belowRun++;
      if (this.belowRun >= this.offsetFrames) events.push(this.endTake(this.belowStart));
    } else this.belowRun = 0;
  }

  /** 切れ間の中央値を新しい背景音にする。0.3秒分たまるまでは前の値のまま */
  private remeasure(db: number): void {
    const perSec = Math.round(1 / this.params.frameSec);
    this.idle.push(db);
    if (this.idle.length > perSec) this.idle.shift();
    if (this.idle.length >= 0.3 * perSec) this.threshold = clampBackground(percentile(this.idle, 50), this.params) + this.params.aboveBackgroundDb;
  }

  private endTake(end: number): SegmentEvent {
    const take = { start: this.takeStart, end };
    const counted = end - this.takeStart >= this.minTake;
    if (counted) this.counted.push(take);
    this.inTake = false;
    this.idle = [];
    this.aboveRun = 0;
    this.belowRun = 0;
    return { type: 'take-ended', take, counted };
  }
}

/** 保存済みの音声全体を区切る（検証ラボ・解析のやり直し） */
export function segmentAll(
  x: Float32Array,
  fs: number,
  p: SegmentationParams,
  preRollFrameLevels: number[] | null,
): { takes: Take[]; backgroundDb: number; thresholdDb: number; tooShort: Take[] } {
  const bg = backgroundLevel(p, preRollFrameLevels, () => frameLevels(x, fs, p.frameSec));
  const s = new Segmenter(fs, p, bg);
  const events = [...s.push(x), ...s.finish(x.length)];
  const tooShort = events.flatMap((e) => (e.type === 'take-ended' && !e.counted ? [e.take] : []));
  return { takes: [...s.takes], backgroundDb: bg, thresholdDb: s.thresholdDb, tooShort };
}
