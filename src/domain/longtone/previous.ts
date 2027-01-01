/** 前回の記録（15 §15.2）：今回より前で、同じ音があるいちばん新しい回の、最後のもの */
import type { LongToneNote, LongToneSession } from '../model/longtone.ts';

export type PreviousNote = { audioId: string; sampleRate: number; startedAt: string; note: LongToneNote };

export function previousNotes(sessions: LongToneSession[], current: LongToneSession): Map<number, PreviousNote> {
  const out = new Map<number, PreviousNote>();
  const earlier = sessions.filter((s) => s.id !== current.id && s.startedAt < current.startedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  // 古い順に上書きしていけば、いちばん新しい回の最後の音が残る
  for (const s of earlier) {
    for (const b of s.breaths) {
      for (const note of b.notes) {
        if (note.targetMidi !== null && note.offsetCents !== null) out.set(note.targetMidi, { audioId: b.audioId, sampleRate: s.sampleRate, startedAt: s.startedAt, note });
      }
    }
  }
  return out;
}
