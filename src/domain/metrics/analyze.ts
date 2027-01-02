/** 録音1件の解析（05）。純粋関数（N-07） */
import { peakDbfsOf } from '../audio/headroom.ts';
import { powerSpectrum } from '../dsp/fft.ts';
import { rmsDb } from '../dsp/rms.ts';
import { hann } from '../dsp/window.ts';
import { targetHz, type WrittenNote } from '../music/note.ts';
import { median } from '../tuner/realtimeTuner.ts';
import type { AnalysisResult, AnalysisSummary, Stat, TakeMetrics } from '../model/analysis.ts';
import { ANALYSIS_VERSION, type AnalysisParams } from '../model/params.ts';
import type { Take } from '../segmentation/segmenter.ts';
import { bandEnergy, brightness, HARMONIC_COUNT, harmonicBalanceDb, harmonicEnergies, hnrDb } from './harmonics.ts';
import { levelTrack, mean, pitchTrack, sd, toCents, type Track } from './pitchTrack.ts';

export type AnalyzeInput = {
  samples: Float32Array;
  sampleRate: number;
  takes: Take[];
  note: WrittenNote;
  referencePitchHz: number;
  segmentation: AnalysisResult['segmentation'];
  computedAt: string;
};

export function stat(values: (number | null | undefined)[]): Stat {
  const v = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length === 0 ? null : { mean: mean(v), sd: sd(v) };
}

/** 収録全体のピッチ列から、[from, to) に窓が収まるフレームを取り出す */
function sliceTrack(whole: Track, from: number, to: number): Track {
  const first = Math.ceil(from / whole.hop);
  const values: (number | null)[] = [];
  for (let i = first; i < whole.values.length && i * whole.hop + whole.window <= to; i++) values.push(whole.values[i]!);
  return { hop: whole.hop, window: whole.window, values, offset: first * whole.hop };
}

/** 安定区間の倍音・明るさ・息の成分。高さの取れたフレームがなければ null */
export function steadyHarmonics(x: Float32Array, fs: number, steady: Take, pt: Track, p: AnalysisParams): Pick<TakeMetrics, 'harmonicsDb' | 'brightness' | 'hnrDb'> | null {
  // FFTフレームの中心時刻のピッチを使う
  const n = p.fftSize;
  const w = hann(n);
  const sumE = Array(HARMONIC_COUNT).fill(0) as number[];
  let sumBand = 0, sumHarm = 0, frames = 0;
  for (let s = steady.start; s + n <= steady.end; s += p.fftHop) {
    const center = s + n / 2;
    const idx = Math.round((center - (pt.offset ?? 0) - pt.window / 2) / pt.hop);
    const f0 = pt.values[Math.min(pt.values.length - 1, Math.max(0, idx))];
    if (f0 == null) continue;
    const spec = powerSpectrum(x.subarray(s, s + n), n, w);
    const e = harmonicEnergies(spec, fs, n, f0, p.harmonicBandwidth);
    e.forEach((v, i) => (sumE[i]! += v));
    sumHarm += e.reduce((a, b) => a + b, 0);
    sumBand += bandEnergy(spec, fs, n, p.noiseBandLow * f0, p.noiseBandHigh * f0);
    frames++;
  }
  if (frames === 0) return null;
  const avg = sumE.map((v) => v / frames);
  return { harmonicsDb: harmonicBalanceDb(avg), brightness: brightness(avg), hnrDb: hnrDb(sumHarm / frames, sumBand / frames, p.hnrMaxDb) };
}

function analyzeTake(x: Float32Array, fs: number, take: Take, index: number, target: number, p: AnalysisParams, whole: Track): TakeMetrics {
  const steady = { start: take.start + Math.round(p.onsetTrimSec * fs), end: take.end - Math.round(p.offsetTrimSec * fs) };
  const base: TakeMetrics = {
    takeIndex: index, take, steady, f0Hz: null, harmonicsDb: Array(HARMONIC_COUNT).fill(-80), brightness: null, hnrDb: null,
    pitchOffsetCents: null, pitchSdCents: null, levelSdDb: null, meanLevelDbfs: rmsDb(x, take.start, take.end - take.start), peakDbfs: peakDbfsOf(x, take.start, take.end), wrongNote: false,
  };
  if (steady.end - steady.start < p.minSteadySec * fs) return { ...base, excluded: 'too-short' };

  base.meanLevelDbfs = rmsDb(x, steady.start, steady.end - steady.start);
  const pt = sliceTrack(whole, steady.start, steady.end);
  const valid = pt.values.filter((v): v is number => v !== null);
  const levels = levelTrack(x, fs, p, steady.start, steady.end).values as number[];
  base.levelSdDb = sd(levels);
  if (valid.length > 0) {
    base.f0Hz = median(valid);
    base.wrongNote = Math.abs(1200 * Math.log2(base.f0Hz / target)) >= p.wrongNoteCents;
  }

  Object.assign(base, steadyHarmonics(x, fs, steady, pt, p));

  if (pt.values.length === 0 || valid.length / pt.values.length < p.minValidRatio) {
    return { ...base, levelSdDb: null, excluded: 'pitch-undetermined' };
  }
  const cents = toCents(valid, target) as number[];
  base.pitchOffsetCents = mean(cents);
  base.pitchSdCents = sd(cents);
  return base;
}

/** 1周期の波形（05 §5.5）：各周期を128点にし、RMSを1にそろえ、相互相関で位相をそろえて平均 */
export function averagePeriod(x: Float32Array, fs: number, steady: Take, f0: number, points = 128, maxPeriods = 200): number[] {
  const period = fs / f0;
  const acc = new Float64Array(points);
  let count = 0;
  for (let k = 0; k < maxPeriods; k++) {
    const start = steady.start + k * period;
    if (start + period + 1 >= steady.end) break;
    const cyc = new Float64Array(points);
    let ss = 0;
    for (let i = 0; i < points; i++) {
      const t = start + (i * period) / points;
      const i0 = Math.floor(t);
      const fr = t - i0;
      cyc[i] = x[i0]! * (1 - fr) + x[i0 + 1]! * fr;
      ss += cyc[i]! ** 2;
    }
    const rms = Math.sqrt(ss / points);
    if (rms <= 0) continue;
    let shift = 0;
    if (count > 0) {
      let best = -Infinity;
      for (let s = 0; s < points; s++) {
        let c = 0;
        for (let i = 0; i < points; i++) c += acc[i]! * cyc[(i + s) % points]!;
        if (c > best) { best = c; shift = s; }
      }
    }
    for (let i = 0; i < points; i++) acc[i]! += cyc[(i + shift) % points]! / rms;
    count++;
  }
  return count === 0 ? [] : Array.from(acc, (v) => v / count);
}

/** wholePitch：同じ音声・同じピッチのパラメータで計算済みのピッチ列（検証ラボで使い回す） */
export function analyzeRecording(input: AnalyzeInput, p: AnalysisParams, wholePitch?: Track): AnalysisResult {
  const { samples: x, sampleRate: fs } = input;
  const target = targetHz(input.note, input.referencePitchHz);
  const whole = wholePitch ?? pitchTrack(x, fs, p);
  const takes = input.takes.map((t, i) => analyzeTake(x, fs, t, i, target, p, whole));
  const usable = takes.filter((t) => t.excluded !== 'too-short');
  const stable = usable.filter((t) => !t.excluded);
  const summary: AnalysisSummary = {
    brightness: stat(usable.map((t) => t.brightness)),
    hnrDb: stat(usable.map((t) => t.hnrDb)),
    meanLevelDbfs: stat(usable.map((t) => t.meanLevelDbfs)),
    pitchOffsetCents: stat(stable.map((t) => t.pitchOffsetCents)),
    pitchSdCents: stat(stable.map((t) => t.pitchSdCents)),
    levelSdDb: stat(stable.map((t) => t.levelSdDb)),
    harmonicsDb: Array.from({ length: HARMONIC_COUNT }, (_, i) => stat(usable.filter((t) => t.brightness !== null).map((t) => t.harmonicsDb[i]))),
  };

  // 音量の形：onset からの 10 ms ごとの dBFS をテイク間で平均
  const hop = Math.round(p.hopSec * fs);
  const shapes = input.takes.map((t) => levelTrack(x, fs, { levelWindow: hop, hopSec: p.hopSec }, t.start, t.end).values as number[]);
  const len = Math.max(0, ...shapes.map((s) => s.length));
  const levelShape = Array.from({ length: len }, (_, i) => {
    const v = shapes.map((s) => s[i]).filter((d): d is number => d !== undefined);
    return mean(v);
  });

  const best = stable[0] ?? usable.find((t) => t.f0Hz !== null);
  return {
    analysisVersion: ANALYSIS_VERSION,
    takes,
    summary,
    series: {
      levelShape,
      pitchTrack: toCents(whole.values, target),
      hopSeconds: whole.hop / fs,
      period: best?.f0Hz ? averagePeriod(x, fs, best.steady, best.f0Hz) : [],
    },
    segmentation: input.segmentation,
    computedAt: input.computedAt,
  };
}

/** ピッチ列の計算に効くパラメータ（これが同じならピッチ列を使い回せる） */
export function pitchParamsKey(p: AnalysisParams): string {
  return JSON.stringify([p.yinWindow, p.hopSec, p.yinThreshold, p.minHz, p.maxHz, p.maxAperiodicity, p.minRmsDb]);
}
