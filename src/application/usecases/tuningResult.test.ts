import { describe, expect, it } from 'vitest';
import { targetHz } from '../../domain/music/note.ts';
import type { Analyzer } from '../ports/Analyzer.ts';
import { analyzeTuning } from './tuningResult.ts';

describe('analyzeTuning', () => {
  it('指定音の目標の高さに対するセントで、有効フレームだけからずれと揺れを出す', async () => {
    const t = targetHz('G4', 442);
    const analyzer: Analyzer = {
      pitchTrack: async () => ({ hop: 441, window: 2489, hz: [null, t * 2 ** (10 / 1200), t * 2 ** (20 / 1200), null] }),
    };
    const r = await analyzeTuning(analyzer, { samples: new Float32Array(10), sampleRate: 44100, note: 'G4', referencePitchHz: 442 });
    expect(r.offsetCents).toBeCloseTo(15);
    expect(r.sdCents).toBeCloseTo(Math.SQRT2 * 5);
    expect(r.validFrames).toBe(2);
    expect(r.centsTrack[0]).toBeNull();
    expect(r.hopSeconds).toBeCloseTo(0.01);
  });
});
