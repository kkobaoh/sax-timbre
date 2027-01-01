import { describe, expect, it } from 'vitest';
import { advanceLive, INITIAL_LIVE, type LiveNotes } from './liveNotes.ts';

const hz = (m: number) => 442 * 2 ** ((m - 69) / 12);
const DT = 4096 / 48000;
/** [MIDI または null, 秒] を順に流す */
function play(parts: [number | null, number][], a4 = 442): LiveNotes {
  let s = INITIAL_LIVE, t = 0;
  for (const [m, sec] of parts) for (const end = t + sec; t < end; t += DT) s = advanceLive(s, { t, hz: m === null ? null : hz(m) }, a4);
  return s;
}

describe('何音目かの目安', () => {
  it('半音変わって落ち着いたら次の音', () => {
    expect(play([[58, 4]])).toMatchObject({ count: 1, sounding: true });
    expect(play([[58, 4], [57, 4], [56, 4]])).toMatchObject({ count: 3, sounding: true });
  });
  it('短い別の音や揺れでは増えない', () => {
    expect(play([[58, 2], [62, 0.2], [57, 2]]).count).toBe(2);
    expect(play([[58, 1], [58.3, 0.5], [57.8, 0.5], [58, 1]]).count).toBe(1);
    expect(play([[58, 2], [70, 1], [58, 1]]).count).toBe(1);
  });
  it('息を継ぐと、同じ高さでも次の音。0.2秒の切れ目は続き', () => {
    expect(play([[58, 2], [null, 1]])).toMatchObject({ count: 1, sounding: false });
    expect(play([[58, 2], [null, 1], [58, 2]]).count).toBe(2);
    expect(play([[58, 2], [null, 0.17], [58, 2]]).count).toBe(1);
  });
  it('始まる前と、同じ時刻の知らせでは変わらない', () => {
    expect(play([[null, 2]])).toMatchObject({ count: 0, sounding: false });
    const s = play([[58, 1]]);
    expect(advanceLive(s, { t: s.t, hz: hz(50) }, 442)).toBe(s);
  });
});
