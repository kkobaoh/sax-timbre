/** 検証ラボで変えるパラメータの範囲（12 §12.6）と JSON の読み書き */
import { DEFAULT_ANALYSIS, DEFAULT_SEGMENTATION, type AnalysisParams, type SegmentationParams } from '../model/params.ts';

type Range = { min: number; max: number; step: number; label: string; unit?: string; options?: readonly number[] };

export const ANALYSIS_RANGES: Record<keyof AnalysisParams, Range> = {
  onsetTrimSec: { min: 0, max: 2, step: 0.05, label: '吹き始めから除く', unit: '秒' },
  offsetTrimSec: { min: 0, max: 2, step: 0.05, label: '終わりから除く', unit: '秒' },
  minSteadySec: { min: 0.2, max: 5, step: 0.1, label: '安定区間の最短', unit: '秒' },
  fftSize: { min: 4096, max: 16384, step: 4096, label: 'FFTの点数', options: [4096, 8192, 16384] },
  fftHop: { min: 256, max: 8192, step: 256, label: 'FFTの移動量', unit: '点' },
  harmonicBandwidth: { min: 0.02, max: 0.49, step: 0.01, label: '倍音の帯域（f0の±）', unit: '倍' },
  noiseBandLow: { min: 0.1, max: 1, step: 0.1, label: '息の成分の帯域（下端）', unit: '×f0' },
  noiseBandHigh: { min: 2, max: 30, step: 0.5, label: '息の成分の帯域（上端）', unit: '×f0' },
  hnrMaxDb: { min: 20, max: 100, step: 5, label: '息の成分の上限', unit: 'dB' },
  yinWindow: { min: 512, max: 8192, step: 256, label: 'YINの積分窓', unit: '点' },
  hopSec: { min: 0.005, max: 0.05, step: 0.005, label: 'ピッチ列・音量列の移動', unit: '秒' },
  yinThreshold: { min: 0.01, max: 0.5, step: 0.01, label: 'YINのしきい値' },
  minHz: { min: 50, max: 400, step: 10, label: '探索範囲（下限）', unit: 'Hz' },
  maxHz: { min: 400, max: 2000, step: 50, label: '探索範囲（上限）', unit: 'Hz' },
  maxAperiodicity: { min: 0.05, max: 1, step: 0.05, label: '無効にする非周期性' },
  minRmsDb: { min: -90, max: -10, step: 1, label: '無効にする音量（未満）', unit: 'dBFS' },
  minValidRatio: { min: 0, max: 1, step: 0.05, label: '有効フレーム率の下限' },
  levelWindow: { min: 256, max: 8192, step: 256, label: '音量の揺れの窓', unit: '点' },
  wrongNoteCents: { min: 10, max: 100, step: 5, label: '吹き間違いとするずれ', unit: 'セント' },
};

export const SEGMENTATION_RANGES: Record<Exclude<keyof SegmentationParams, 'background'>, Range> = {
  frameSec: { min: 0.005, max: 0.05, step: 0.005, label: 'フレーム', unit: '秒' },
  aboveBackgroundDb: { min: 3, max: 60, step: 1, label: '背景音からの高さ', unit: 'dB' },
  onsetHoldSec: { min: 0.01, max: 1, step: 0.01, label: '開始の継続', unit: '秒' },
  offsetHoldSec: { min: 0.05, max: 2, step: 0.05, label: '終了の継続', unit: '秒' },
  minTakeSec: { min: 0.5, max: 10, step: 0.1, label: '最短', unit: '秒' },
  targetTakes: { min: 1, max: 10, step: 1, label: '目標のテイク数', unit: '回' },
  backgroundPercentile: { min: 1, max: 50, step: 1, label: '背景音のパーセンタイル', unit: '%' },
  backgroundMinDb: { min: -120, max: -40, step: 1, label: '背景音の下限', unit: 'dBFS' },
  backgroundMaxDb: { min: -80, max: -10, step: 1, label: '背景音の上限', unit: 'dBFS' },
};

export type LabParams = { analysis: AnalysisParams; segmentation: SegmentationParams };
export const DEFAULT_LAB_PARAMS: LabParams = { analysis: DEFAULT_ANALYSIS, segmentation: DEFAULT_SEGMENTATION };

function checkNumber(errors: string[], key: string, v: unknown, r: Range) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return errors.push(`${r.label}（${key}）が数値ではありません`);
  if (v < r.min || v > r.max) return errors.push(`${r.label}（${key}）は ${r.min}〜${r.max} です`);
  if (r.options && !r.options.includes(v)) errors.push(`${r.label}（${key}）は ${r.options.join('・')} のどれかです`);
  return 0;
}

/** 範囲外の項目の説明。空ならすべて有効 */
export function validateLabParams(p: LabParams): string[] {
  const errors: string[] = [];
  for (const [k, r] of Object.entries(ANALYSIS_RANGES)) checkNumber(errors, k, p.analysis[k as keyof AnalysisParams], r);
  for (const [k, r] of Object.entries(SEGMENTATION_RANGES)) checkNumber(errors, k, p.segmentation[k as keyof SegmentationParams], r);
  if (p.segmentation.background !== 'pre-roll' && p.segmentation.background !== 'percentile') errors.push('背景音の求め方（background）は pre-roll か percentile です');
  if (p.analysis.minHz >= p.analysis.maxHz) errors.push('探索範囲の下限は上限より小さくしてください');
  if (p.analysis.noiseBandLow >= p.analysis.noiseBandHigh) errors.push('息の成分の帯域の下端は上端より小さくしてください');
  if (p.segmentation.backgroundMinDb >= p.segmentation.backgroundMaxDb) errors.push('背景音の下限は上限より小さくしてください');
  return errors;
}

export function labParamsToJson(p: LabParams): string {
  return JSON.stringify(p, null, 2);
}

/** 貼り付けた JSON を読む。足りない項目は正式な値で補い、範囲外ならエラー */
export function parseLabParams(text: string): { ok: true; params: LabParams } | { ok: false; errors: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['JSONとして読めません'] };
  }
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['JSONの形が違います'] };
  const r = raw as Partial<Record<keyof LabParams, object>>;
  const params: LabParams = {
    analysis: { ...DEFAULT_ANALYSIS, ...(r.analysis ?? {}) },
    segmentation: { ...DEFAULT_SEGMENTATION, ...(r.segmentation ?? {}) },
  };
  const errors = validateLabParams(params);
  return errors.length ? { ok: false, errors } : { ok: true, params };
}

/** 正式な値と違う項目 */
export function changedKeys(p: LabParams): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(p.analysis)) if (DEFAULT_ANALYSIS[k as keyof AnalysisParams] !== v) out.push(`analysis.${k}`);
  for (const [k, v] of Object.entries(p.segmentation)) if (DEFAULT_SEGMENTATION[k as keyof SegmentationParams] !== v) out.push(`segmentation.${k}`);
  return out;
}
