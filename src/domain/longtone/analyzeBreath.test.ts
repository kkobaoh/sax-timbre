import { describe, expect, it } from 'vitest';
import { midiToHz } from '../music/note.ts';
import { ClickRemover, clickSamples } from '../metronome/click.ts';
import { slurredTone } from '../testing/synth.ts';
import { analyzeBreath, mergeWithPrevious, splitAt } from './analyzeBreath.ts';

const FS = 48000, A4 = 442;
const ctx = { start: 58, previous: null, referencePitchHz: A4 };
/** 実音 MIDI の並びを1音 sec 秒でつなげる。offset はセント */
const slur = (notes: number[], sec: number, offset: (k: number, t: number) => number = () => 0, extra = {}) =>
  slurredTone({
    fs: FS, seconds: notes.length * sec, noiseDb: -60, ...extra,
    hzAt: (t) => {
      const k = Math.min(notes.length - 1, Math.floor(t / sec));
      return midiToHz(notes[k]!, A4) * 2 ** (offset(k, t - k * sec) / 1200);
    },
  });
const ten = Array.from({ length: 10 }, (_, i) => 58 - i);

describe('ひと息の解析', () => {
  it('つなげた10音の音名と、音ごとのずれ', () => {
    const cents = [5, -8, 12, 0, -15, 3, 9, -4, 7, -11];
    const r = analyzeBreath(slur(ten, 1.5, (k) => cents[k]!), FS, ctx);
    expect(r.notes.map((n) => n.targetMidi)).toEqual(ten);
    r.notes.forEach((n, i) => {
      expect(Math.abs(n.offsetCents! - cents[i]!)).toBeLessThan(1);
      expect(n.sdCents!).toBeLessThan(1.5);
      expect(n.clipped).toBe(false);
      expect(n.levelSdDb).not.toBeNull();
      expect(n.harmonicsDb).toHaveLength(15);
    });
  }, 30_000);

  it('揺れは標準偏差（±20セントのビブラートで約14）', () => {
    const r = analyzeBreath(slur([58, 57], 3, (_, t) => 20 * Math.sin(2 * Math.PI * 5 * t)), FS, ctx);
    for (const n of r.notes) expect(Math.abs(n.sdCents! - 13.5)).toBeLessThan(1.5);
  });

  it('変わり目の別の音（0.2秒）は、ずれと揺れに入らない', () => {
    const r = analyzeBreath(slur([58, 57, 56], 2, (k, t) => (k > 0 && t < 0.2 ? 400 : 5)), FS, ctx);
    expect(r.notes.map((n) => n.targetMidi)).toEqual([58, 57, 56]);
    for (const n of r.notes) {
      expect(Math.abs(n.offsetCents! - 5)).toBeLessThan(1);
      expect(n.sdCents!).toBeLessThan(2);
    }
  });

  it('割れた音は音量と倍音だけ外し、ずれと揺れは残す', () => {
    const x = slur([58, 57], 2, () => 6);
    for (let i = 0; i < 2 * FS; i++) x[i] = Math.max(-1, Math.min(1, x[i]! * 9)); // 1音目だけ
    const [a, b] = analyzeBreath(x, FS, ctx).notes;
    expect(a).toMatchObject({ clipped: true, levelSdDb: null, harmonicsDb: null, targetMidi: 58 });
    expect(Math.abs(a!.offsetCents! - 6)).toBeLessThan(1);
    expect(a!.sdCents!).toBeLessThan(1.5);
    expect(b!.clipped).toBe(false);
    expect(b!.levelSdDb).not.toBeNull();
  });

  it('メトロノームの音が入っても、取り除いた後なら同じ', () => {
    const x = slur([58, 57, 56], 2, () => -7);
    const click = clickSamples(FS, true);
    for (let at = 0; at + click.length < x.length; at += FS) click.forEach((v, i) => { x[at + i]! += 0.2 * v; });
    const r = analyzeBreath(new ClickRemover(FS).process(x, true), FS, ctx);
    expect(r.notes.map((n) => n.targetMidi)).toEqual([58, 57, 56]);
    for (const n of r.notes) expect(Math.abs(n.offsetCents! + 7)).toBeLessThan(1);
  });

  it('始めの音でオクターブが決まる', () => {
    const x = slur([58, 57], 1.5);
    expect(analyzeBreath(x, FS, { ...ctx, start: 70 }).notes.map((n) => n.targetMidi)).toEqual([70, 69]);
  });

  it('全体が45セント低くても、いちばん近い半音が目標', () => {
    const r = analyzeBreath(slur([58, 57], 2, () => -45), FS, ctx);
    expect(r.notes.map((n) => [n.targetMidi, Math.round(n.offsetCents!)])).toEqual([[58, -45], [57, -45]]);
  });

  it('雑音だけなら音はない', () => {
    expect(analyzeBreath(slurredTone({ fs: FS, seconds: 2, hzAt: () => null, noiseDb: -20 }), FS, ctx).notes).toEqual([]);
  });
});

describe('分け方の直し', () => {
  const x = slur([58, 57, 56], 2, () => 0);
  const first = analyzeBreath(x, FS, ctx);

  it('前の音とつなげる。ひと息の最初の音ではできない', () => {
    const b = mergeWithPrevious(first.notes, 2)!;
    const r = analyzeBreath(x, FS, ctx, { track: first.track, bounds: b });
    expect(r.notes).toHaveLength(2);
    expect(r.notes[1]!.end).toBe(first.notes[2]!.end);
    expect(r.notes[0]).toEqual(first.notes[0]);
    expect(mergeWithPrevious(first.notes, 0)).toBeNull();
  });

  it('選んだ所で分ける。0.5秒に足りない側ができるときはできない', () => {
    const at = first.notes[1]!.start + FS;
    const r = analyzeBreath(x, FS, ctx, { track: first.track, bounds: splitAt(first.notes, 1, at, FS)! });
    expect(r.notes).toHaveLength(4);
    expect(r.notes[2]!.start).toBe(at);
    expect(r.notes.map((n) => n.targetMidi)).toEqual([58, 57, 57, 56]);
    expect(splitAt(first.notes, 1, first.notes[1]!.start + 0.3 * FS, FS)).toBeNull();
  });
});
