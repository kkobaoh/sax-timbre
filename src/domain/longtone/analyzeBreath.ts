/** ひと息を音ごとに分け、ずれと揺れを求める（15 §15.4、§15.5）。純粋関数（N-07） */
import { measureLevel } from '../audio/level.ts';
import { steadyHarmonics } from '../metrics/analyze.ts';
import { levelTrack, mean, pitchTrack, sd, type Track } from '../metrics/pitchTrack.ts';
import { MIN_MANUAL_NOTE_SEC, type LongToneNote } from '../model/longtone.ts';
import { DEFAULT_ANALYSIS } from '../model/params.ts';
import { midiToHz } from '../music/note.ts';
import { median } from '../tuner/realtimeTuner.ts';
import { breathOctave, DEFAULT_LONGTONE, foldOctaves, splitByPitch } from './split.ts';

/** 変わり目とみなさない、区間の中央値からの幅（セント） */
const SETTLED_CENTS = 50;
/** 落ち着いたとみなす長さ（秒） */
const SETTLED_SEC = 0.1;
/** 必ず除く長さ（秒）：ひと息の始め・終わり・音と音の間 */
const TRIM_SEC = { breathStart: 0.3, breathEnd: 0.2, between: 0.1 };
/** 片側で除く上限（区間の長さに対する割合） */
const MAX_TRIM = 0.4;
/** 高さの取れない所の前後で除く長さ（秒） */
const GAP_MARGIN_SEC = 0.05;
const MIN_STEADY_SEC = 0.3;
const MIN_VALID = 0.8;

export type BreathContext = {
  /** 始めの音（実音のMIDI番号） */
  start: number;
  /** 前のひと息の最後の音（実音のMIDI番号）。最初のひと息なら null */
  previous: number | null;
  referencePitchHz: number;
};

/** 2回目からの計算に使い回すもの：高さの列（なければ計算する）と、手で直した境目（サンプル位置。先頭と末尾を含む） */
export type BreathReuse = { track?: Track; bounds?: number[] };

export type BreathAnalysis = {
  notes: LongToneNote[];
  /** 10 msごとの高さ（Hz、オクターブを直す前） */
  track: Track;
  /** 同じ列の、オクターブを直した高さ（実音のMIDI番号、小数つき） */
  midi: (number | null)[];
};

export function analyzeBreath(x: Float32Array, fs: number, ctx: BreathContext, reuse?: BreathReuse): BreathAnalysis {
  const track = reuse?.track ?? pitchTrack(x, fs, DEFAULT_ANALYSIS);
  const hopSec = track.hop / fs;
  const raw = track.values.map((f) => (f === null ? null : 69 + 12 * Math.log2(f / ctx.referencePitchHz)));
  const folded = foldOctaves(raw, hopSec, DEFAULT_LONGTONE);
  const firstSecond = folded.filter((v): v is number => v !== null).slice(0, Math.round(1 / hopSec));
  if (firstSecond.length === 0) return { notes: [], track, midi: folded };
  const shift = breathOctave(median(firstSecond), ctx);
  const midi = folded.map((v) => (v === null ? null : v + shift));

  const center = track.window / 2;
  const bounds = reuse?.bounds ?? splitByPitch(midi, hopSec, DEFAULT_LONGTONE).map((b, i, all) =>
    i === 0 ? 0 : i === all.length - 1 ? x.length : Math.round(b * track.hop + center));
  // 倍音は、オクターブを直した高さで測る
  const pitch: Track = { ...track, values: midi.map((m) => (m === null ? null : midiToHz(m, ctx.referencePitchHz))) };
  const notes = bounds.slice(0, -1).map((start, i) =>
    measureNote(x, fs, midi, pitch, { start, end: bounds[i + 1]! }, { first: i === 0, last: i === bounds.length - 2 }));
  return { notes, track, midi };
}

function measureNote(x: Float32Array, fs: number, midi: (number | null)[], pitch: Track, span: { start: number; end: number }, at: { first: boolean; last: boolean }): LongToneNote {
  const hopSec = pitch.hop / fs;
  const center = pitch.window / 2;
  const toFrame = (sample: number) => Math.min(midi.length, Math.max(0, Math.ceil((sample - center) / pitch.hop)));
  const from = toFrame(span.start), to = toFrame(span.end);
  const clipped = measureLevel(x.subarray(span.start, span.end)).clipped;
  const none: LongToneNote = { ...span, steady: { ...span }, targetMidi: null, offsetCents: null, sdCents: null, clipped, levelSdDb: null, harmonicsDb: null };
  const all = midi.slice(from, to);
  const present = all.filter((v): v is number => v !== null);
  if (present.length === 0) return none;

  const mid = median(present);
  const targetMidi = Math.round(mid);
  const run = Math.max(1, Math.round(SETTLED_SEC / hopSec));
  const limit = Math.floor(all.length * MAX_TRIM);
  // 端から見て、中央値の近くに SETTLED_SEC 続けて居る所まで進む
  const settledAt = (v: (number | null)[], fixedSec: number) => {
    const fixed = Math.min(limit, Math.round(fixedSec / hopSec));
    let bad = -1;
    const near = (m: number | null | undefined) => m != null && Math.abs(m - mid) * 100 <= SETTLED_CENTS;
    for (let i = 0; i < limit; i++) {
      if (!near(v[i])) bad = i;
      else if (i - bad >= run) break;
    }
    // 乱れの直後は、高さを測る窓にまだ前の音が入っているので少し余分に除く
    const settled = bad < 0 ? 0 : bad + 1 + Math.round(GAP_MARGIN_SEC / hopSec);
    return Math.min(limit, Math.max(fixed, settled));
  };
  const a = from + settledAt(all, at.first ? TRIM_SEC.breathStart : TRIM_SEC.between);
  const b = to - settledAt([...all].reverse(), at.last ? TRIM_SEC.breathEnd : TRIM_SEC.between);
  const steady = { start: Math.max(span.start, Math.round(a * pitch.hop + center)), end: Math.min(span.end, Math.round(b * pitch.hop + center)) };
  if (steady.end - steady.start < MIN_STEADY_SEC * fs) return { ...none, steady, targetMidi };

  const margin = Math.round(GAP_MARGIN_SEC / hopSec);
  const cents: number[] = [];
  let valid = 0;
  for (let i = a; i < b; i++) {
    const m = midi[i];
    if (m == null) continue;
    valid++;
    const nearGap = midi.slice(Math.max(a, i - margin), Math.min(b, i + margin + 1)).includes(null);
    if (!nearGap) cents.push((m - targetMidi) * 100);
  }
  const measured = valid >= MIN_VALID * (b - a) && cents.length > 1;
  return {
    ...none,
    steady,
    targetMidi,
    offsetCents: measured ? mean(cents) : null,
    sdCents: measured ? sd(cents) : null,
    // 割れると音量の揺れは小さく、倍音は違って出るので持たない
    levelSdDb: clipped || !measured ? null : sd(levelTrack(x, fs, DEFAULT_ANALYSIS, steady.start, steady.end).values as number[]),
    harmonicsDb: clipped ? null : (steadyHarmonics(x, fs, steady, pitch, DEFAULT_ANALYSIS)?.harmonicsDb ?? null),
  };
}

const boundsOf = (notes: LongToneNote[]) => [...notes.map((n) => n.start), notes.at(-1)!.end];

/** index 番目の音を、同じひと息の前の音とつなげた境目。最初の音なら null */
export function mergeWithPrevious(notes: LongToneNote[], index: number): number[] | null {
  if (index <= 0 || index >= notes.length) return null;
  return boundsOf(notes).filter((_, i) => i !== index);
}

/** index 番目の音を at（サンプル位置）で分けた境目。前後のどちらかが短すぎれば null */
export function splitAt(notes: LongToneNote[], index: number, at: number, fs: number): number[] | null {
  const n = notes[index];
  const min = MIN_MANUAL_NOTE_SEC * fs;
  if (!n || at - n.start < min || n.end - at < min) return null;
  const b = boundsOf(notes);
  b.splice(index + 1, 0, Math.round(at));
  return b;
}
