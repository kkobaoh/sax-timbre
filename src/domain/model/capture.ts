import type { Take } from '../segmentation/segmenter.ts';
import type { MicSettings } from './mic.ts';

/** R1：収録の上限（04-audio-pipeline.md §4.1） */
export const MAX_CAPTURE_SECONDS = 60;
/** ワークレットが送るチャンクの長さ（点） */
export const CHUNK_FRAMES = 4096;

/** 手動で収録した1件（R1。保存はRVから） */
export type CapturedRecording = {
  startedAt: Date;
  sampleRate: number;
  /** モノラル、−1〜1 */
  samples: Float32Array;
  mic: MicSettings;
  /** 収録中に音割れがあったか */
  clipped: boolean;
  /** 収録中に検出した途切れの回数 */
  dropouts: number;
  /** 上限に達して自動で止まったか */
  reachedLimit: boolean;
  /** 音量の時間変化（チャンクごとの RMS dBFS と、その時刻（秒）） */
  levelTrack: { t: number; rmsDb: number }[];
  /** 録音開始直前1秒のフレームのレベル（dBFS、10 msごと） */
  preRollFrameDb: number[];
  /** 収録中に数えたテイク（サンプル位置は収録の先頭から） */
  takes: Take[];
  /** 目標のテイク数がそろって自動で止まったか */
  reachedTargetTakes: boolean;
};
