/** 解析結果の型（05 §5.7） */
import type { Take } from '../segmentation/segmenter.ts';

export type TakeMetrics = {
  takeIndex: number;
  take: Take;
  /** 安定区間（サンプル位置） */
  steady: Take;
  f0Hz: number | null;
  harmonicsDb: number[];
  brightness: number | null;
  hnrDb: number | null;
  pitchOffsetCents: number | null;
  pitchSdCents: number | null;
  levelSdDb: number | null;
  meanLevelDbfs: number;
  /** テイク全体（吹き始めを含む）のいちばん大きい音（dBFS）。上限（0 dBFS）までの余裕を見るため */
  peakDbfs: number;
  /** 指定音から ±50 セント以上ずれた */
  wrongNote: boolean;
  excluded?: 'too-short' | 'pitch-undetermined';
};

export type Stat = { mean: number; sd: number | null } | null;

export const SCALAR_METRICS = ['brightness', 'hnrDb', 'pitchOffsetCents', 'pitchSdCents', 'levelSdDb', 'meanLevelDbfs'] as const;
export type ScalarMetric = (typeof SCALAR_METRICS)[number];

export type AnalysisSummary = Record<ScalarMetric, Stat> & { harmonicsDb: Stat[] };

export type AnalysisResult = {
  analysisVersion: number;
  takes: TakeMetrics[];
  summary: AnalysisSummary;
  series: {
    /** 音量の形：onset から 10 ms ごとの dBFS（テイク平均） */
    levelShape: number[];
    /** 高さの軌跡：目標の高さからのセント（収録全体、10 ms ごと） */
    pitchTrack: (number | null)[];
    hopSeconds: number;
    /** 1周期の波形（128点、RMS=1）。判定には使わない */
    period: number[];
  };
  segmentation: { backgroundDb: number; thresholdDb: number; tooShort: Take[] };
  computedAt: string;
};
