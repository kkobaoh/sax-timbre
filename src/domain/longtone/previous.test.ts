import { describe, expect, it } from 'vitest';
import type { LongToneNote, LongToneSession } from '../model/longtone.ts';
import { previousNotes } from './previous.ts';

const note = (targetMidi: number | null, offsetCents: number | null): LongToneNote => ({
  start: 0, end: 1, steady: { start: 0, end: 1 }, targetMidi, offsetCents, sdCents: 1, clipped: false, levelSdDb: null, harmonicsDb: null,
});
const session = (id: string, startedAt: string, ...breaths: LongToneNote[][]): LongToneSession => ({
  id, startedAt, startMidi: 58, bpm: 60, referencePitchHz: 442, sampleRate: 48000, mic: {} as never, dropouts: 0, analysisVersion: 1, appVersion: '',
  breaths: breaths.map((notes, i) => ({ audioId: `${id}-${i}`, durationSamples: 1, edited: false, notes })),
});

describe('前回の記録', () => {
  const now = session('c', '2027-01-03T00:00:00Z', [note(58, 9)]);
  it('今回より前で、同じ音があるいちばん新しい回。同じ回に何度もあれば最後', () => {
    const a = session('a', '2027-01-01T00:00:00Z', [note(58, 1), note(57, 2)]);
    const b = session('b', '2027-01-02T00:00:00Z', [note(58, 3)], [note(58, 4)]);
    const later = session('d', '2027-01-04T00:00:00Z', [note(58, 99)]);
    const p = previousNotes([a, later, b, now], now);
    expect(p.get(58)).toMatchObject({ audioId: 'b-1', note: { offsetCents: 4 } });
    expect(p.get(57)).toMatchObject({ audioId: 'a-0', note: { offsetCents: 2 } });
    expect(p.has(56)).toBe(false);
  });
  it('数値のない記録は飛ばす', () => {
    const a = session('a', '2027-01-01T00:00:00Z', [note(58, 1)]);
    const b = session('b', '2027-01-02T00:00:00Z', [note(58, null), note(null, null)]);
    expect(previousNotes([a, b], now).get(58)?.note.offsetCents).toBe(1);
  });
});
