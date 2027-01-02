import { describe, expect, it } from 'vitest';
import { targetHz } from '../../domain/music/note.ts';
import { formatCents, recentTrace, tunerView } from './tuner.ts';

describe('チューナーの表示', () => {
  it('+20セントの真ん中のソ', () => {
    const v = tunerView(targetHz('G4', 442) * 2 ** (20 / 1200), 442);
    expect(v).toMatchObject({ kind: 'note', letter: 'G', solfege: 'ソ', concert: 'B♭3', centsText: '+20', judgementText: '少し高い' });
    expect(v.kind === 'note' && v.needle).toBeCloseTo(0.7);
  });
  it('英語の音名：シは B、シ♭は B♭', () => {
    const at = (midi: number) => tunerView(442 * 2 ** ((midi - 69) / 12), 442);
    expect(at(62)).toMatchObject({ letter: 'B', solfege: 'シ', centsText: '±0', judgementText: '合っています' });
    expect(at(60.85)).toMatchObject({ letter: 'B♭', solfege: 'シ♭', centsText: '−15', judgementText: '少し低い' });
    expect(at(57.3)).toMatchObject({ letter: 'F♯', centsText: '+30', judgementText: '高い' });
  });
  it('音がなければ消える', () => {
    expect(tunerView(null, 442)).toEqual({ kind: 'silent' });
  });
  it('セントの書式', () => {
    expect(formatCents(-4.4)).toBe('−4 セント');
    expect(formatCents(0.2)).toBe('±0 セント');
    expect(formatCents(4.25, 1)).toBe('+4.3 セント');
  });
  it('直近5秒だけを残す', () => {
    const f = targetHz('G4', 442);
    const pts = [{ t: 1, hz: f }, { t: 6.5, hz: null }, { t: 7, hz: f }];
    expect(recentTrace(pts, 7, 442)).toEqual([{ t: 4.5, cents: null }, { t: 5, cents: expect.closeTo(0, 6) }]);
  });
});
