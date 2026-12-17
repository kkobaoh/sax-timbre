import { describe, expect, it } from 'vitest';
import { DEFAULT_SEGMENTATION as P } from '../model/params.ts';
import { concat, harmonicTone, silence } from '../testing/synth.ts';
import { backgroundLevel, frameLevels, Segmenter, segmentAll } from './segmenter.ts';

const FS = 8000;
const tone = (sec: number) => harmonicTone({ f0: 234, fs: FS, seconds: sec, amplitudesDb: [0, -6], peak: 0.3 });
const noise = (sec: number, db = -60, seed = 3) => {
  let s = seed;
  const a = 10 ** (db / 20) * Math.sqrt(3);
  return Float32Array.from({ length: Math.round(sec * FS) }, () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return a * ((s / 2147483648) * 2 - 1);
  });
};

describe('区切り', () => {
  it('ロングトーン3回を3つのテイクに区切る（開始・終了の位置）', () => {
    const x = concat(noise(1), tone(4), noise(1), tone(4), noise(1), tone(4), noise(1));
    const r = segmentAll(x, FS, P, null);
    expect(r.takes).toHaveLength(3);
    expect(r.takes[0]!.start / FS).toBeCloseTo(1, 1);
    expect(r.takes[0]!.end / FS).toBeCloseTo(5, 1);
    expect(r.takes[2]!.start / FS).toBeCloseTo(11, 1);
    expect(r.backgroundDb).toBeCloseTo(-60, 0);
  });

  it('最短3秒：2.99秒は数えず、3.00秒は数える', () => {
    const r1 = segmentAll(concat(noise(1), tone(2.99), noise(1)), FS, P, null);
    expect(r1.takes).toHaveLength(0);
    expect(r1.tooShort).toHaveLength(1);
    expect(segmentAll(concat(noise(1), tone(3.0), noise(1)), FS, P, null).takes).toHaveLength(1);
  });

  it('開始は0.1秒続いてから。0.09秒の音は始まりにならない', () => {
    const s = new Segmenter(FS, P, -60);
    expect(s.push(concat(noise(0.5), tone(0.09), noise(0.5)))).toEqual([]);
    const ev = s.push(tone(0.1));
    expect(ev).toEqual([{ type: 'take-started', start: Math.round(1.09 * FS) }]);
  });

  it('終了は0.3秒下回ってから。0.29秒の切れ目ではテイクは続く', () => {
    const x = concat(noise(1), tone(2), noise(0.29), tone(2), noise(1));
    const r = segmentAll(x, FS, P, null);
    expect(r.takes).toHaveLength(1);
    expect(r.takes[0]!.end / FS).toBeCloseTo(5.29, 1);
  });

  it('収録の終わりでテイクの途中なら、そこで終える', () => {
    const r = segmentAll(concat(noise(1), tone(3.5)), FS, P, null);
    expect(r.takes).toEqual([{ start: FS, end: 4.5 * FS }]);
  });

  it('背景音：開始直前の中央値。なければ10パーセンタイル。−90〜−40 dBFS に収める', () => {
    const pre = frameLevels(noise(1, -70), FS, P.frameSec);
    expect(backgroundLevel(P, pre, () => [])).toBeCloseTo(-70, 0);
    expect(backgroundLevel(P, null, () => [-100, -80, -20, -20, -20, -20, -20, -20, -20, -20, -20])).toBe(-80);
    expect(backgroundLevel(P, frameLevels(noise(1, -30), FS, P.frameSec), () => [])).toBe(-40);
    expect(backgroundLevel(P, frameLevels(silence(1, FS), FS, P.frameSec), () => [])).toBe(-90);
    expect(backgroundLevel({ ...P, background: 'percentile' }, pre, () => Array(10).fill(-75))).toBe(-75);
  });
});
