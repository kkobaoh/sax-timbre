/**
 * 解析と区切りのパラメータの正式な値（05、04 §4.4）。
 * 検証ラボで決めた値をここに貼り、ANALYSIS_VERSION を上げる（12 §12.5）。
 */
/** 版の履歴：1＝最初、2＝テイクのピーク（peakDbfs）を追加、3＝YIN の1オクターブ下の確かめ（基音が弱い音で1オクターブ上と判定していた）、4＝その確かめを、谷が浅いときだけにする（雑音の少ない高い音で1オクターブ下と判定していた） */
export const ANALYSIS_VERSION = 4;

export type AnalysisParams = {
  /** 吹き始めから除く秒数 */
  onsetTrimSec: number;
  /** 終わりから除く秒数 */
  offsetTrimSec: number;
  /** 安定区間がこれ未満のテイクは解析しない */
  minSteadySec: number;
  fftSize: 4096 | 8192 | 16384;
  /** FFTの移動量（点） */
  fftHop: number;
  /** 倍音の帯域（f0 の ±何割） */
  harmonicBandwidth: number;
  /** 息の成分を測る帯域（f0 の何倍から何倍まで） */
  noiseBandLow: number;
  noiseBandHigh: number;
  hnrMaxDb: number;
  /** YIN の積分窓（点） */
  yinWindow: number;
  /** ピッチ列・音量列の移動（秒） */
  hopSec: number;
  yinThreshold: number;
  minHz: number;
  maxHz: number;
  /** これを超える非周期性は無効 */
  maxAperiodicity: number;
  /** これ未満の RMS（dBFS）は無効 */
  minRmsDb: number;
  /** 安定区間の有効フレーム率の下限 */
  minValidRatio: number;
  /** 音量の揺れに使う RMS の窓（点） */
  levelWindow: number;
  /** 指定音とこれ以上ずれたら吹き間違い（セント） */
  wrongNoteCents: number;
};

export const DEFAULT_ANALYSIS: AnalysisParams = {
  onsetTrimSec: 0.5,
  offsetTrimSec: 0.3,
  minSteadySec: 1.0,
  fftSize: 8192,
  fftHop: 2048,
  harmonicBandwidth: 0.2,
  noiseBandLow: 0.5,
  noiseBandHigh: 15.5,
  hnrMaxDb: 60,
  yinWindow: 2048,
  hopSec: 0.01,
  yinThreshold: 0.15,
  minHz: 100,
  maxHz: 1000,
  maxAperiodicity: 0.2,
  minRmsDb: -50,
  minValidRatio: 0.8,
  levelWindow: 2048,
  wrongNoteCents: 50,
};

export type SegmentationParams = {
  /** フレームの長さ（秒） */
  frameSec: number;
  /** 背景音から何 dB 上を音とみなすか */
  aboveBackgroundDb: number;
  /** 開始とみなす継続秒数 */
  onsetHoldSec: number;
  /** 終了とみなす継続秒数 */
  offsetHoldSec: number;
  /** これ未満のテイクは数えない */
  minTakeSec: number;
  /** この数のテイクで自動停止 */
  targetTakes: number;
  /** 背景音の求め方：録音開始直前1秒の中央値、または収録全体の10パーセンタイル（D6） */
  background: 'pre-roll' | 'percentile';
  backgroundPercentile: number;
  backgroundMinDb: number;
  backgroundMaxDb: number;
};

export const DEFAULT_SEGMENTATION: SegmentationParams = {
  frameSec: 0.01,
  aboveBackgroundDb: 20,
  onsetHoldSec: 0.1,
  offsetHoldSec: 0.3,
  minTakeSec: 3,
  targetTakes: 3,
  background: 'pre-roll',
  backgroundPercentile: 10,
  backgroundMinDb: -90,
  backgroundMaxDb: -40,
};
