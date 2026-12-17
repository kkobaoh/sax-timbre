/** 検証ラボで判定する指標と、テイクの値の取り出し */
import type { TakeMetrics } from '../model/analysis.ts';
import { HARMONIC_COUNT } from '../metrics/harmonics.ts';

export type LabMetric = { key: string; label: string; unit: string; digits: number };

export const LAB_METRICS: LabMetric[] = [
  { key: 'brightness', label: '明るさ', unit: '', digits: 2 },
  { key: 'hnrDb', label: '息の成分（HNR）', unit: 'dB', digits: 1 },
  { key: 'pitchSdCents', label: 'ピッチの揺れ', unit: 'セント', digits: 1 },
  { key: 'levelSdDb', label: '音量の揺れ', unit: 'dB', digits: 2 },
  { key: 'pitchOffsetCents', label: '高さのずれ', unit: 'セント', digits: 1 },
  ...Array.from({ length: HARMONIC_COUNT }, (_, i) => ({ key: `h${i + 1}`, label: `第${i + 1}倍音`, unit: 'dB', digits: 1 })),
];

export function takeValues(t: TakeMetrics): Record<string, number | null> {
  const out: Record<string, number | null> = {
    brightness: t.brightness,
    hnrDb: t.hnrDb,
    pitchSdCents: t.pitchSdCents,
    levelSdDb: t.levelSdDb,
    pitchOffsetCents: t.pitchOffsetCents,
  };
  for (let i = 0; i < HARMONIC_COUNT; i++) out[`h${i + 1}`] = t.brightness === null ? null : t.harmonicsDb[i]!;
  if (t.excluded === 'too-short') for (const k of Object.keys(out)) out[k] = null;
  return out;
}
