import { describe, expect, it } from 'vitest';
import { targetHz } from '../music/note.ts';
import { cents, concat, harmonicTone, silence } from '../testing/synth.ts';
import { RealtimeHarmonics } from './realtimeHarmonics.ts';
import { judge, readingFor, RealtimeTuner } from './realtimeTuner.ts';

const FS = 48000;
const chunks = (x: Float32Array, n = 4096) => Array.from({ length: Math.floor(x.length / n) }, (_, i) => x.subarray(i * n, (i + 1) * n));

describe('チューナー', () => {
  it('+20セントの真ん中のソ：音名と +20 セント、もう少し（高い）', () => {
    const f = targetHz('G4', 442) * 2 ** (20 / 1200);
    const r = readingFor(f, 442);
    expect(r.label).toEqual({ letter: 'G', solfege: 'ソ', written: 'G4', concert: 'B♭3' });
    expect(r.cents).toBeCloseTo(20, 6);
    expect(r.judgement).toBe('slightly-high');
  });

  it('判定の境界', () => {
    expect(judge(10)).toBe('in-tune');
    expect(judge(-10.01)).toBe('slightly-low');
    expect(judge(20.0000001)).toBe('slightly-high');
    expect(judge(20)).toBe('slightly-high');
    expect(judge(20.01)).toBe('high');
    expect(judge(-25)).toBe('low');
  });

  it('基準ピッチ440と442で約7.85セント変わる', () => {
    const f = targetHz('G4', 442);
    expect(readingFor(f, 440).cents - readingFor(f, 442).cents).toBeCloseTo(1200 * Math.log2(442 / 440), 6);
  });

  it('直近5回の中央値を返し、無音で null になって履歴を捨てる', () => {
    const f0 = 234.14;
    const t = new RealtimeTuner();
    const x = concat(harmonicTone({ f0, fs: FS, seconds: 1 }), silence(0.2, FS));
    const out = chunks(x).map((c) => t.push(c, FS));
    const voiced = out.slice(0, 10);
    for (const hz of voiced) expect(Math.abs(cents(hz!, f0))).toBeLessThan(1);
    expect(out.at(-1)).toBeNull();
  });
});

describe('リアルタイム倍音', () => {
  it('既知の倍音比を ±2 dB で表示し、基音が無効なら消える', () => {
    const f0 = 234.14;
    const amplitudesDb = Array.from({ length: 15 }, (_, i) => -4 * i);
    const x = harmonicTone({ f0, fs: FS, seconds: 1, amplitudesDb });
    const h = new RealtimeHarmonics();
    let bars: number[] | null = null;
    for (const c of chunks(x)) {
      h.append(c);
      bars = h.compute(f0, FS) ?? bars;
    }
    const total = amplitudesDb.reduce((a, d) => a + 10 ** (d / 10), 0);
    const expected = amplitudesDb.map((d) => Math.max(-60, d - 10 * Math.log10(total)));
    expected.forEach((e, i) => expect(Math.abs(bars![i]! - e)).toBeLessThan(2));
    expect(h.compute(null, FS)).toBeNull();
  });

  it('8192点たまるまでは出さない', () => {
    const h = new RealtimeHarmonics();
    h.append(new Float32Array(4096).fill(0.1));
    expect(h.compute(234, FS)).toBeNull();
  });
});
