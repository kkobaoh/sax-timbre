import { describe, expect, it } from 'vitest';
import { concat, harmonicTone, silence } from '../testing/synth.ts';
import { LONGTONE_SEGMENTATION } from '../model/longtone.ts';
import { Segmenter } from '../segmentation/segmenter.ts';

const FS = 16000;
const noise = (seconds: number, db: number, seed: number) => harmonicTone({ f0: 200, fs: FS, seconds, amplitudesDb: [-200], peak: 1e-9, noiseDb: db, seed });
const tone = (seconds: number, peak = 0.3) => harmonicTone({ f0: 234, fs: FS, seconds, peak, fadeSec: 0.02 });
const takes = (x: Float32Array, bg = -70) => {
  const s = new Segmenter(FS, LONGTONE_SEGMENTATION, bg, { remeasureBackground: true });
  s.push(x);
  s.finish(x.length);
  return s.takes.map((t) => [t.start / FS, t.end / FS]);
};

describe('ロングトーン用の区切り', () => {
  it('2秒の音も残し、1秒の音は残さない', () => {
    expect(takes(concat(silence(1, FS), tone(2), silence(1, FS), tone(1), silence(1, FS)))).toHaveLength(1);
  });
  it('背景音が大きくなったら、切れ間で測り直す', () => {
    // 背景音 −70 → −52 dBFS。測り直さないと、しきい値（−50）に近い小さな物音まで音とみなす
    const x = concat(tone(3), noise(2, -52, 3), noise(2, -40, 5), noise(1, -52, 4), tone(3), noise(1, -52, 6));
    expect(takes(x)).toHaveLength(2);
    const fixed = new Segmenter(FS, LONGTONE_SEGMENTATION, -70);
    fixed.push(x);
    fixed.finish(x.length);
    expect(fixed.takes).toHaveLength(3);
  });
  it('背景音が小さくなったら、しきい値も下げて小さい音を拾う', () => {
    expect(takes(concat(noise(1, -65, 1), tone(3, 0.02)), -45)).toHaveLength(1);
  });
});
