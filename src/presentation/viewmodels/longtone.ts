/** ロングトーン用の画面の表示（15 §15.1） */
import { DEFAULT_START_MIDI, START_RANGE, type LongToneSession } from '../../domain/model/longtone.ts';
import { labelForConcert, type NoteLabel } from '../../domain/music/noteName.ts';
import { signed } from './tuner.ts';

/** 「前回 → 今回」。digits を省くと符号つきの整数（ずれ）、あれば符号なしの小数（揺れ） */
export function change(previous: number | null, current: number | null, digits?: number): string {
  const f = (v: number | null) => (v === null ? '—' : digits === undefined ? signed(v) : v.toFixed(digits));
  return `${f(previous)} → ${f(current)}`;
}

export function noteName(midi: number | null): NoteLabel {
  return midi === null ? { letter: '不明', solfege: '', written: '', concert: '' } : labelForConcert(midi);
}

/** 始めの音の候補（高い順） */
export function startOptions(): { midi: number; label: string }[] {
  return Array.from({ length: START_RANGE.max - START_RANGE.min + 1 }, (_, i) => {
    const midi = START_RANGE.max - i;
    const n = noteName(midi);
    return { midi, label: `${n.written}（${midi === DEFAULT_START_MIDI ? '真ん中の' : ''}${n.solfege}）` };
  });
}

type Summarized = Pick<LongToneSession, 'startedAt' | 'startMidi'> & { breaths: { durationSamples: number; notes: unknown[] }[] };

/** これまでの記録の1行 */
export function recordSummary(s: Summarized): { date: string; detail: string; bytes: number } {
  const d = new Date(s.startedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const n = noteName(s.startMidi);
  return {
    date: `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
    detail: `${n.written}（${n.solfege}）から・${s.breaths.reduce((a, b) => a + b.notes.length, 0)}音`,
    bytes: s.breaths.reduce((a, b) => a + b.durationSamples * 2, 0),
  };
}

export function megabytes(bytes: number): string {
  return `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB`;
}
