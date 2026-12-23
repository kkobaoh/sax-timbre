import { describe, expect, it } from 'vitest';
import { measureLevel } from '../audio/level.ts';
import { analyzeRecording } from '../metrics/analyze.ts';
import { DEFAULT_ANALYSIS, DEFAULT_SEGMENTATION } from '../model/params.ts';
import { targetHz, WRITTEN_NOTES, type WrittenNote } from '../music/note.ts';
import { segmentAll } from '../segmentation/segmenter.ts';
import { concat, harmonicTone, silence } from '../testing/synth.ts';
import { CLICK_LOW_HZ, clickRemovalFilter, ClickRemover, clickSamples } from './click.ts';

const RATES = [44100, 48000];

/** フィルターの利得（dB） */
function gainDb(h: Float64Array, hz: number, fs: number): number {
  const half = (h.length - 1) / 2;
  let g = 0;
  for (let k = -half; k <= half; k++) g += h[k + half]! * Math.cos((2 * Math.PI * hz * k) / fs);
  return 20 * Math.log10(Math.max(1e-9, Math.abs(g)));
}

/** 実際と同じ4096点ずつ通す */
function filtered(x: Float32Array, fs: number, remove = true): Float32Array {
  const r = new ClickRemover(fs);
  const parts: Float32Array[] = [];
  for (let i = 0; i < x.length; i += 4096) parts.push(r.process(x.subarray(i, i + 4096), remove));
  return concat(...parts);
}

/** 1秒ごとにクリックを混ぜる。響き（遅れて届く小さい音）もつける */
function withClicks(x: Float32Array, fs: number, amp: number): Float32Array {
  const y = x.slice();
  for (let b = 0; b * fs < x.length; b++) {
    const c = clickSamples(fs, b % 4 === 0, 'shaker');
    for (const [delay, g] of [[0, 1], [0.013, 0.5], [0.041, 0.25]] as const) {
      const at = Math.round((b + delay) * fs);
      for (let i = 0; i < c.length && at + i < y.length; i++) y[at + i]! += amp * g * c[i]!;
    }
  }
  return y;
}

function analyze(x: Float32Array, fs: number, note: WrittenNote) {
  const seg = segmentAll(x, fs, DEFAULT_SEGMENTATION, null);
  return analyzeRecording(
    { samples: x, sampleRate: fs, takes: seg.takes, note, referencePitchHz: 442, segmentation: { backgroundDb: seg.backgroundDb, thresholdDb: seg.thresholdDb, tooShort: seg.tooShort }, computedAt: '2026-12-22T00:00:00Z' },
    DEFAULT_ANALYSIS,
  );
}

describe('クリック音の除去', () => {
  it('除く帯域は、3音とも第15倍音までと息の成分の帯域より上にある', () => {
    for (const n of WRITTEN_NOTES) expect(targetHz(n, 442) * DEFAULT_ANALYSIS.noiseBandHigh).toBeLessThanOrEqual(CLICK_LOW_HZ - 250);
  });

  it.each(RATES)('%i Hz：取り除く高さは −55 dB 以下、その下は ±0.1 dB', (fs) => {
    const h = clickRemovalFilter(fs)!;
    for (let f = CLICK_LOW_HZ; f <= fs / 2; f += 50) expect(gainDb(h, f, fs)).toBeLessThan(-55);
    for (let f = 0; f <= CLICK_LOW_HZ - 250; f += 50) expect(Math.abs(gainDb(h, f, fs))).toBeLessThan(0.1);
  });

  it.each(RATES)('%i Hz：強拍も弱拍も 50 dB 以上小さくなる', (fs) => {
    for (const accent of [true, false]) {
      const x = concat(silence(0.1, fs), clickSamples(fs, accent, 'shaker').map((v) => v * 0.5), silence(0.1, fs));
      expect(measureLevel(filtered(x, fs)).peak / measureLevel(x).peak).toBeLessThan(10 ** (-50 / 20));
    }
  });

  it.each(['wood', 'shaker'] as const)('%s：始めと終わりが0で（プツッと鳴らない）、強拍のほうが大きい', (sound) => {
    const [a, n] = [clickSamples(48000, true, sound), clickSamples(48000, false, sound)];
    for (const x of [a, n]) {
      expect(Math.abs(x[0]!)).toBeLessThan(0.01);
      expect(Math.abs(x.at(-1)!)).toBeLessThan(0.01);
    }
    expect(measureLevel(a).peak).toBeLessThanOrEqual(1);
    expect(measureLevel(n).peak).toBeLessThan(0.8 * measureLevel(a).peak);
  });

  it('除去しないときは、遅れるだけで値は変わらない', () => {
    const x = harmonicTone({ f0: 234, fs: 48000, seconds: 0.5, peak: 0.4 });
    const y = filtered(x, 48000, false);
    const d = new ClickRemover(48000).delay;
    expect(d / 48000).toBeLessThan(0.01);
    expect(y.slice(d)).toEqual(x.slice(0, x.length - d));
  });

  it('音割れの判定は元の音と同じ', () => {
    const loud = harmonicTone({ f0: 234, fs: 48000, seconds: 0.3, peak: 1.5 }).map((v) => Math.max(-1, Math.min(1, v)));
    expect(measureLevel(filtered(loud, 48000)).clipped).toBe(true);
    const near = loud.map((v) => v * 0.985);
    expect(measureLevel(filtered(near, 48000)).clipped).toBe(false);
  });

  it.each(WRITTEN_NOTES)('%s：クリックが混ざっても、除去すれば指標はクリックなしと同じ', (note) => {
    const fs = 48000;
    const tone = harmonicTone({ f0: targetHz(note, 442), fs, seconds: 4.5, peak: 0.4, noiseDb: -58, fadeSec: 0.02, amplitudesDb: Array.from({ length: 15 }, (_, i) => -3 * i) });
    const clean = concat(silence(1, fs), tone, silence(1, fs));
    const a = analyze(clean, fs, note).takes[0]!;
    const b = analyze(filtered(withClicks(clean, fs, 0.2), fs), fs, note).takes[0]!;
    expect(Math.abs(b.f0Hz! / a.f0Hz! - 1)).toBeLessThan(1e-4);
    expect(Math.abs(b.brightness! - a.brightness!)).toBeLessThan(0.02);
    expect(Math.abs(b.hnrDb! - a.hnrDb!)).toBeLessThan(0.3);
    b.harmonicsDb.forEach((v, i) => expect(Math.abs(v - a.harmonicsDb[i]!)).toBeLessThan(0.3));
  });

  it('クリックだけではテイクの始まりと数えない', () => {
    const fs = 48000;
    const quiet = harmonicTone({ f0: 234, fs, seconds: 6, peak: 0.0005, noiseDb: -70 });
    expect(segmentAll(filtered(withClicks(quiet, fs, 0.2), fs), fs, DEFAULT_SEGMENTATION, null).takes).toHaveLength(0);
  });
});
