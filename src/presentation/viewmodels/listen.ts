/** 倍音を変えて聴く（13-listen.md）の表示用の変換 */
import type { AnalysisResult, TakeMetrics } from '../../domain/model/analysis.ts';
import { brightnessOfLevels, clampLevel, gainsFor, MAX_BOOST_DB } from '../../domain/resynthesis/harmonicEdit.ts';
import { fmt } from './result.ts';

/** 高さが決まったテイク（元にできるテイク） */
export function listenableTakes(a: AnalysisResult): TakeMetrics[] {
  return a.takes.filter((t) => t.f0Hz !== null && t.harmonicsDb.length > 0);
}

/** スライダーの初期値：テイクの倍音バランス（1 dB 刻み、−60 dB 未満は −60） */
export function initialLevels(t: TakeMetrics): number[] {
  return t.harmonicsDb.map((d) => clampLevel(Math.round(d)));
}

export type ListenView = {
  rows: { n: number; value: number; text: string; original: string | null }[];
  brightness: { original: string; edited: string };
  changed: boolean;
  /** +20 dB の上限にかかった倍音があるときの注記 */
  limitNote: string | null;
  gainsDb: number[];
};

const db = (v: number) => `${fmt(v, 0)} dB`;

export function listenView(t: TakeMetrics, levels: number[]): ListenView {
  const start = initialLevels(t);
  // 元は初期値（1 dB 刻みにそろえた値）。変えていない倍音は 0 dB（そのまま）になる
  const { gainsDb, limited } = gainsFor(start, levels);
  return {
    rows: levels.map((v, i) => ({ n: i + 1, value: v, text: db(v), original: v === start[i] ? null : `元 ${db(start[i]!)}` })),
    // テイクの明るさはフレームごとの値の平均なので、スライダーの値から計算した値とは少し違う。
    // 変えていなければ同じ値になるように、変えた分の差だけを足す（13 §13.4）
    brightness: {
      original: fmt(t.brightness, 2),
      edited: fmt(t.brightness === null ? null : t.brightness + brightnessOfLevels(levels) - brightnessOfLevels(start), 2),
    },
    changed: levels.some((v, i) => v !== start[i]),
    limitNote: limited.length
      ? `第${limited.join('・')}倍音は元が小さいため、加工では +${MAX_BOOST_DB} dB までしか大きくしていません（雑音も一緒に大きくなるため）。`
      : null,
    gainsDb,
  };
}
