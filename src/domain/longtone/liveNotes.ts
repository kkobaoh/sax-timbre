/** 練習中に「何音目か」を数える目安（15 §15.1）。終わった後の分け方（split.ts）とは別 */
import { median } from '../tuner/realtimeTuner.ts';

/** 新しい高さが次の音になるまでの秒数と、切れ目が息継ぎになるまでの秒数 */
const NEXT_NOTE_SEC = 0.5;
const FIRST_NOTE_SEC = 0.2;
const BREATH_SEC = 0.3;
/** 今の音とみなす幅（半音） */
const SAME_NOTE = 0.6;

export type LiveNotes = {
  /** 始めてから数えた音の数。鳴っている間は、その番号の音を録っている */
  count: number;
  sounding: boolean;
  /** 最後に受け取った時刻（秒） */
  t: number;
  /** 今の音の高さ（MIDI番号） */
  current: number | null;
  /** 次の音かもしれない高さ */
  candidate: { midi: number; since: number; heard: number[] } | null;
  /** 最後に高さが取れた時刻 */
  lastHeard: number;
};

export const INITIAL_LIVE: LiveNotes = { count: 0, sounding: false, t: -Infinity, current: null, candidate: null, lastHeard: -Infinity };

export function advanceLive(s: LiveNotes, frame: { t: number; hz: number | null }, a4Hz: number): LiveNotes {
  const { t, hz } = frame;
  if (t <= s.t) return s;
  if (hz === null) {
    const breath = t - s.lastHeard > BREATH_SEC;
    return { ...s, t, candidate: null, sounding: s.sounding && !breath, current: breath ? null : s.current };
  }
  let midi = 69 + 12 * Math.log2(hz / a4Hz);
  // 鳴っている間のオクターブの飛びは、今の音に寄せる
  if (s.current !== null) midi += 12 * Math.round((s.current - midi) / 12);
  const next = { ...s, t, lastHeard: t };
  if (s.current !== null && Math.abs(midi - s.current) < SAME_NOTE) return { ...next, candidate: null };
  const c = s.candidate && Math.abs(midi - s.candidate.midi) < SAME_NOTE
    ? { ...s.candidate, heard: [...s.candidate.heard, midi] }
    : { midi, since: t, heard: [midi] };
  const hold = s.current === null ? FIRST_NOTE_SEC : NEXT_NOTE_SEC;
  if (t - c.since < hold) return { ...next, candidate: c };
  return { ...next, count: s.count + 1, sounding: true, current: median(c.heard), candidate: null };
}
