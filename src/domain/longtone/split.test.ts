import { describe, expect, it } from 'vitest';
import { irregularCents } from '../testing/synth.ts';
import { breathOctave, DEFAULT_LONGTONE, foldOctaves, splitByPitch } from './split.ts';

const P = DEFAULT_LONGTONE;
const HOP = 0.01;
/** 1音 sec 秒で、notes（MIDI番号）を順につなげた高さの列 */
const track = (notes: number[], sec: number, at: (i: number, k: number) => number | null = (_, k) => notes[k]!) =>
  Array.from({ length: Math.round((notes.length * sec) / HOP) }, (_, i) => at(i, Math.min(notes.length - 1, Math.floor((i * HOP) / sec))));
const chromatic = Array.from({ length: 10 }, (_, i) => 58 - i);
const seconds = (b: number[]) => b.map((x) => x * HOP);
const expectBounds = (b: number[], sec: number, n: number, tol = 0.11) => {
  expect(b).toHaveLength(n + 1);
  seconds(b).forEach((t, i) => expect(Math.abs(t - i * sec)).toBeLessThanOrEqual(tol));
};

describe('ひと息を高さで分ける', () => {
  it.each([1.5, 2, 4])('つなげた10音（1音%s秒）', (sec) => {
    expectBounds(splitByPitch(track(chromatic, sec), HOP, P), sec, 10);
  });

  it('1音だけなら1つ', () => {
    expectBounds(splitByPitch(track([58], 2), HOP, P), 2, 1);
  });

  it.each([1, 2, 3])('不規則な揺れ（標準偏差20セント、乱数%s）でも音の数は変わらない', (seed) => {
    const w = irregularCents(40, 20, seed);
    expectBounds(splitByPitch(track(chromatic, 4, (i, k) => chromatic[k]! + w(i * HOP) / 100), HOP, P), 4, 10, 0.3);
  });

  it('隣の音程が±20セントばらつき、全体が45セント低くても分かれる', () => {
    expectBounds(splitByPitch(track(chromatic, 2, (_, k) => chromatic[k]! - 0.45 + (k % 2 ? 0.2 : -0.2)), HOP, P), 2, 10);
  });

  it('変わり目に0.2秒だけ別の音が鳴っても、音は増えない', () => {
    const b = splitByPitch(track(chromatic, 3, (i, k) => (k > 0 && (i * HOP) % 3 < 0.2 ? chromatic[k]! + 4 : chromatic[k]!)), HOP, P);
    expectBounds(b, 3, 10, 0.31);
  });

  it('0.2秒の息継ぎ（高さが取れない）では分けない', () => {
    const b = splitByPitch(track([58, 57], 3, (i, k) => (i * HOP > 1.4 && i * HOP < 1.6 ? null : [58, 57][k]!)), HOP, P);
    expectBounds(b, 3, 2);
  });

  it('高さが取れなければ区切りはない', () => {
    expect(splitByPitch(track([58], 2, () => null), HOP, P)).toEqual([]);
    expect(splitByPitch([], HOP, P)).toEqual([]);
  });
});

describe('オクターブ', () => {
  it('途中の1オクターブの飛びを直す', () => {
    const v = track([58, 57], 2, (i, k) => [58, 57][k]! + (i % 50 > 40 ? 12 : 0));
    expect(foldOctaves(v, HOP, P).every((m, i) => m === [58, 57][Math.floor(i / 200)])).toBe(true);
  });

  it('高さが取れない所は null のまま', () => {
    expect(foldOctaves([58, null, 70], HOP, P)).toEqual([58, null, 58]);
  });

  it('最初のひと息は、始めの音に近いオクターブ', () => {
    expect(breathOctave(70, { start: 58, previous: null })).toBe(-12);
    expect(breathOctave(46.2, { start: 58, previous: null })).toBe(12);
    expect(breathOctave(57, { start: 58, previous: null })).toBe(0);
  });

  it('2回目からは、前の音の続きになるときだけずらす', () => {
    expect(breathOctave(61, { start: 58, previous: 50 })).toBe(-12); // 49 の1オクターブ上
    expect(breathOctave(58, { start: 58, previous: 49 })).toBe(0); // 始めの音に戻った
    expect(breathOctave(53, { start: 58, previous: 54 })).toBe(0);
    expect(breathOctave(65, { start: 58, previous: 56 })).toBe(0); // 前の音の続きにならない
  });
});
