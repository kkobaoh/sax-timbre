/**
 * ひと息の中を高さで分ける（15 §15.4）。
 * 高さの列は MIDI 番号（小数つき。1 = 100セント）。取れなかった所は null
 */
import { median } from '../tuner/realtimeTuner.ts';

export type SplitParams = {
  /** オクターブを寄せる基準にする、直前の秒数 */
  octaveMemorySec: number;
  /** 分ける前に中央値をとる長さ（秒） */
  blockSec: number;
  /** 1音の最短（秒） */
  minNoteSec: number;
  /** 区間を1つ増やすごとの費用（セント²） */
  penalty: number;
  /** となりとの差がこれ未満ならつなぐ（セント） */
  joinCents: number;
};

export const DEFAULT_LONGTONE: SplitParams = { octaveMemorySec: 1, blockSec: 0.05, minNoteSec: 1, penalty: 60_000, joinCents: 50 };

type Pitch = number | null;
const valid = (v: Pitch[]): number[] => v.filter((x): x is number => x !== null);
const nearestOctave = (from: number, to: number) => 12 * Math.round((to - from) / 12);

/** 途中のオクターブの飛びを、直前の中央値に近いほうへ直す */
export function foldOctaves(track: Pitch[], hopSec: number, p: SplitParams): Pitch[] {
  const keep = Math.max(1, Math.round(p.octaveMemorySec / hopSec));
  const recent: number[] = [];
  return track.map((v) => {
    if (v === null) return null;
    const fixed = recent.length ? v + nearestOctave(v, median(recent)) : v;
    recent.push(fixed);
    if (recent.length > keep) recent.shift();
    return fixed;
  });
}

/** 始めの音・前の音とこれより離れていたら、オクターブ違いを疑う（半音） */
const SUSPECT_SEMITONES = 2;
/** ずらすと前の音からこれ以内になるときだけずらす（半音） */
const CONTINUES_SEMITONES = 1.5;

/** ひと息全体を何半音ずらすか（−12、0、12…）。first はひと息の始めの高さ */
export function breathOctave(first: number, ref: { start: number; previous: number | null }): number {
  if (ref.previous === null) return nearestOctave(first, ref.start) || 0;
  const near = Math.min(Math.abs(first - ref.start), Math.abs(first - ref.previous));
  if (near <= SUSPECT_SEMITONES) return 0;
  const shift = nearestOctave(first, ref.previous);
  return shift !== 0 && Math.abs(first + shift - ref.previous) <= CONTINUES_SEMITONES ? shift : 0;
}

/** 音の境目（高さの列の番号。先頭の0と末尾の長さを含む）。高さが1つも取れなければ空 */
export function splitByPitch(track: Pitch[], hopSec: number, p: SplitParams): number[] {
  if (valid(track).length === 0) return [];
  const size = Math.max(1, Math.round(p.blockSec / hopSec));
  const blocks: Pitch[] = [];
  for (let i = 0; i < track.length; i += size) {
    const v = valid(track.slice(i, i + size));
    blocks.push(v.length * 2 >= Math.min(size, track.length - i) ? median(v) * 100 : null);
  }
  const bounds = joinClose(blocks, constantRuns(blocks, Math.max(1, Math.round(p.minNoteSec / p.blockSec)), p.penalty), p.joinCents);
  return bounds.map((b) => Math.min(track.length, b * size));
}

/** 高さが一定の区間に分ける：差の2乗の和 + 区間ごとの費用 が最小になる境目 */
function constantRuns(v: Pitch[], min: number, penalty: number): number[] {
  const n = v.length;
  if (n < 2 * min) return [0, n];
  const count = new Float64Array(n + 1), sum = new Float64Array(n + 1), square = new Float64Array(n + 1);
  const base = median(valid(v).length ? valid(v) : [0]); // 桁落ちを防ぐ
  v.forEach((x, i) => {
    const d = x === null ? 0 : x - base;
    count[i + 1] = count[i]! + (x === null ? 0 : 1);
    sum[i + 1] = sum[i]! + d;
    square[i + 1] = square[i]! + d * d;
  });
  const cost = (a: number, b: number) => {
    const c = count[b]! - count[a]!;
    return c === 0 ? 0 : square[b]! - square[a]! - (sum[b]! - sum[a]!) ** 2 / c;
  };
  const best = new Float64Array(n + 1).fill(Infinity);
  const from = new Int32Array(n + 1);
  best[0] = 0;
  for (let b = min; b <= n; b++) {
    for (let a = 0; a <= b - min; a++) {
      const c = best[a]! + cost(a, b) + penalty;
      if (c < best[b]!) { best[b] = c; from[b] = a; }
    }
  }
  const out = [n];
  while (out[0]! > 0) out.unshift(from[out[0]!]!);
  return out;
}

/** となりとの差が小さい境目を、差の小さい順に消す。高さのない区間もとなりにつなぐ */
function joinClose(v: Pitch[], bounds: number[], joinCents: number): number[] {
  const b = [...bounds];
  while (b.length > 2) {
    const centers = b.slice(0, -1).map((s, i) => {
      const x = valid(v.slice(s, b[i + 1]));
      return x.length ? median(x) : null;
    });
    let at = -1, smallest = joinCents;
    for (let i = 1; i < centers.length; i++) {
      const l = centers[i - 1]!, r = centers[i]!;
      const gap = l === null || r === null ? -1 : Math.abs(l - r);
      if (gap < smallest) { smallest = gap; at = i; }
    }
    if (at < 0) break;
    b.splice(at, 1);
  }
  return b;
}
