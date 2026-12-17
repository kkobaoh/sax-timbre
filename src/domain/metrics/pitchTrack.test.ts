import { describe, expect, it } from 'vitest';
import { DEFAULT_ANALYSIS } from '../model/params.ts';
import { concat, harmonicTone, silence } from '../testing/synth.ts';
import { levelTrack, pitchTrack, sd, toCents, tuningSummary } from './pitchTrack.ts';

const FS = 48000;

describe('ピッチ列', () => {
  it('±20セント・5 Hz のビブラート：ずれ ≈ 0、揺れ ≈ 20/√2', () => {
    const f0 = 234.14;
    const x = harmonicTone({ f0, fs: FS, seconds: 3, pitchVibrato: { cents: 20, hz: 5 } });
    const t = pitchTrack(x, FS, DEFAULT_ANALYSIS);
    const s = tuningSummary(toCents(t.values, f0));
    expect(Math.abs(s.offsetCents!)).toBeLessThan(1);
    // YIN の窓（約50 ms）で5 Hzの揺れが少しならされ、約13.2になる。E-17の許容範囲（14.1±2）に入ること
    expect(Math.abs(s.sdCents! - 20 / Math.SQRT2)).toBeLessThan(2);
    expect(s.validFrames).toBe(s.totalFrames);
  });

  it('無音は無効（null）', () => {
    const x = concat(silence(0.5, FS), harmonicTone({ f0: 300, fs: FS, seconds: 0.5 }));
    const t = pitchTrack(x, FS, DEFAULT_ANALYSIS);
    expect(t.values[0]).toBeNull();
    expect(t.values.at(-1)).not.toBeNull();
    expect(t.hop).toBe(480);
  });

  it('音量の揺れ：±3 dB・5 Hz のトレモロで標準偏差 ≈ 3/√2', () => {
    const x = harmonicTone({ f0: 234.14, fs: FS, seconds: 3, levelTremolo: { db: 3, hz: 5 } });
    const l = levelTrack(x, FS, { ...DEFAULT_ANALYSIS, levelWindow: 1024 });
    expect(sd(l.values as number[])!).toBeCloseTo(3 / Math.SQRT2, 0);
  });
});
