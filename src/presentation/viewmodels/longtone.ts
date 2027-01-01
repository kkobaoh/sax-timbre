/** ロングトーン用の画面の表示（15 §15.1） */
import { DEFAULT_START_MIDI, START_RANGE } from '../../domain/model/longtone.ts';
import { labelForConcert } from '../../domain/music/noteName.ts';
import { readingFor, type Judgement } from '../../domain/tuner/realtimeTuner.ts';

const JUDGEMENT: Record<Judgement, string> = {
  'in-tune': '合っています',
  'slightly-high': '少し高い',
  'slightly-low': '少し低い',
  high: '高い',
  low: '低い',
};

const signed = (v: number) => {
  const r = Math.round(v);
  return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r)}`;
};

export type PracticeView = { solfege: string; written: string; cents: string; judgement: string; needle: number };

export function practiceView(hz: number | null, a4Hz: number): PracticeView | null {
  if (hz === null) return null;
  const r = readingFor(hz, a4Hz);
  return {
    solfege: r.label.solfege,
    written: r.label.written,
    cents: signed(r.cents),
    judgement: JUDGEMENT[r.judgement],
    needle: Math.round(Math.min(1, Math.max(0, (r.cents + 50) / 100)) * 1000) / 1000,
  };
}

/** 「前回 → 今回」。digits を省くと符号つきの整数（ずれ）、あれば符号なしの小数（揺れ） */
export function change(previous: number | null, current: number | null, digits?: number): string {
  const f = (v: number | null) => (v === null ? '—' : digits === undefined ? signed(v) : v.toFixed(digits));
  return `${f(previous)} → ${f(current)}`;
}

export function noteName(midi: number | null): { solfege: string; written: string } {
  if (midi === null) return { solfege: '不明', written: '' };
  const { solfege, written } = labelForConcert(midi);
  return { solfege, written };
}

/** 始めの音の候補（高い順） */
export function startOptions(): { midi: number; label: string }[] {
  return Array.from({ length: START_RANGE.max - START_RANGE.min + 1 }, (_, i) => {
    const midi = START_RANGE.max - i;
    const n = noteName(midi);
    return { midi, label: `${midi === DEFAULT_START_MIDI ? '真ん中の' : ''}${n.solfege}（${n.written}）` };
  });
}
