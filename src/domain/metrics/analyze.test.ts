import { describe, expect, it } from 'vitest';
import { targetHz } from '../music/note.ts';
import { DEFAULT_ANALYSIS as P, DEFAULT_SEGMENTATION } from '../model/params.ts';
import { segmentAll } from '../segmentation/segmenter.ts';
import { concat, harmonicTone, silence } from '../testing/synth.ts';
import { analyzeRecording } from './analyze.ts';

const FS = 48000;
const F0 = targetHz('G4', 442);
const SLOPE = Array.from({ length: 15 }, (_, i) => -6 * i);

function threeTakes(extra: Parameters<typeof harmonicTone>[0] extends infer T ? Partial<T> : never = {}) {
  return concat(
    silence(1, FS),
    ...[1, 2, 3].flatMap((seed) => [harmonicTone({ f0: F0, fs: FS, seconds: 4, amplitudesDb: SLOPE, noiseDb: -70, seed, fadeSec: 0.02, ...extra }), silence(1, FS)]),
  );
}

function run(x: Float32Array, note: 'G4' = 'G4') {
  const seg = segmentAll(x, FS, DEFAULT_SEGMENTATION, null);
  return analyzeRecording(
    { samples: x, sampleRate: FS, takes: seg.takes, note, referencePitchHz: 442, segmentation: { backgroundDb: seg.backgroundDb, thresholdDb: seg.thresholdDb, tooShort: seg.tooShort }, computedAt: '2026-12-17T00:00:00Z' },
    P,
  );
}

describe('録音の解析', () => {
  const r = run(threeTakes());

  it('3テイクそれぞれに安定区間と指標がある', () => {
    expect(r.takes).toHaveLength(3);
    const t = r.takes[0]!;
    expect((t.steady.start - t.take.start) / FS).toBeCloseTo(0.5, 2);
    expect((t.take.end - t.steady.end) / FS).toBeCloseTo(0.3, 2);
    expect(t.excluded).toBeUndefined();
    expect(Math.abs(1200 * Math.log2(t.f0Hz! / F0))).toBeLessThan(1);
  });

  it('倍音バランスが既知の値（−6 dB/次）と ±1 dB', () => {
    const total = SLOPE.reduce((a, d) => a + 10 ** (d / 10), 0);
    SLOPE.forEach((d, i) => {
      const expected = d - 10 * Math.log10(total);
      if (expected >= -40) expect(Math.abs(r.summary.harmonicsDb[i]!.mean - expected)).toBeLessThan(1);
    });
  });

  it('ずれ ≈ 0、揺れ ≈ 0、HNR は高い、平均とばらつき', () => {
    expect(Math.abs(r.summary.pitchOffsetCents!.mean)).toBeLessThan(1);
    expect(r.summary.pitchSdCents!.mean).toBeLessThan(1);
    expect(r.summary.hnrDb!.mean).toBeGreaterThan(30);
    expect(r.summary.brightness!.sd).not.toBeNull();
    expect(r.series.period).toHaveLength(128);
    expect(r.series.levelShape.length).toBeGreaterThan(300);
  });

  it('既知のSNRで息の成分（HNR）が ±3 dB', () => {
    // ノイズ −40 dBFS（RMS）。帯域 0.5〜15.5·f0 のうち倍音帯域（±0.2·f0×15本）を除いた幅のノイズ
    const x = threeTakes({ noiseDb: -40 });
    const res = run(x);
    const sigRms = res.takes[0]!.meanLevelDbfs;
    const noisePowerPerHz = 10 ** (-40 / 10) / (FS / 2);
    const bandHz = (15.5 - 0.5) * F0 - 15 * 0.4 * F0;
    const expected = 10 * Math.log10(10 ** (sigRms / 10) / (noisePowerPerHz * bandHz));
    expect(Math.abs(res.summary.hnrDb!.mean - expected)).toBeLessThan(3);
  });

  it('明るさ：−3 dB/次 は −9 dB/次 より明るい', () => {
    const bright = run(threeTakes({ amplitudesDb: SLOPE.map((_, i) => -3 * i) })).summary.brightness!.mean;
    const dark = run(threeTakes({ amplitudesDb: SLOPE.map((_, i) => -9 * i) })).summary.brightness!.mean;
    expect(bright).toBeGreaterThan(dark + 1);
  });

  it('指定と違う音（+100セント）は吹き間違い', () => {
    const wrong = run(threeTakes({ f0: F0 * 2 ** (100 / 1200) }));
    expect(wrong.takes.every((t) => t.wrongNote)).toBe(true);
    expect(r.takes.some((t) => t.wrongNote)).toBe(false);
  });

  it('基音がとても弱い音（実機の録音の倍音のバランス）でも、吹き間違い・オクターブ違いにならない', () => {
    const weak = run(threeTakes({ amplitudesDb: [-18, -1, -16, -11, -23, -19, -20, -30, -29, -26, -20, -23, -29, -23, -36], noiseDb: -50 }));
    expect(weak.takes).toHaveLength(3);
    for (const t of weak.takes) {
      expect(t.wrongNote).toBe(false);
      expect(Math.abs(t.pitchOffsetCents!)).toBeLessThan(2);
      expect(t.pitchSdCents!).toBeLessThan(2);
    }
  });

  it('安定区間が1秒未満のテイクは平均から除く', () => {
    const x = concat(silence(1, FS), harmonicTone({ f0: F0, fs: FS, seconds: 1.5 }), silence(1, FS));
    const res = analyzeRecording({ samples: x, sampleRate: FS, takes: [{ start: FS, end: 2.5 * FS }], note: 'G4', referencePitchHz: 442, segmentation: { backgroundDb: -90, thresholdDb: -70, tooShort: [] }, computedAt: '' }, P);
    expect(res.takes[0]!.excluded).toBe('too-short');
    expect(res.summary.brightness).toBeNull();
  });
});
