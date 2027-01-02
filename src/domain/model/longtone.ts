/** ロングトーン用の画面の記録とパラメータ（15-longtone.md、07 §7.1） */
import type { MicSettings } from './mic.ts';
import { DEFAULT_SEGMENTATION, type SegmentationParams } from './params.ts';

/** 分け方・数値の計算を変えたら上げる */
export const LONGTONE_VERSION = 1;

/** 分けられる音の最短（秒）。手で分けるときも、前後ともこれ以上残す */
export const MIN_MANUAL_NOTE_SEC = 0.5;

/** ひと息の区切り（15 §15.3） */
export const LONGTONE_SEGMENTATION: SegmentationParams = { ...DEFAULT_SEGMENTATION, minTakeSec: 1.5 };

/** 始めの音（実音のMIDI番号）。アルトサックスの最低音（記譜 B♭3）から F♯6 まで */
export const START_RANGE = { min: 49, max: 81 } as const;
/** 真ん中のソ（記譜 G4） */
export const DEFAULT_START_MIDI = 58;

type Span = { start: number; end: number };

export type LongToneNote = Span & {
  /** 変わり目を除いた所（ひと息の中のサンプル位置） */
  steady: Span;
  /** いちばん近い半音（実音のMIDI番号） */
  targetMidi: number | null;
  offsetCents: number | null;
  sdCents: number | null;
  clipped: boolean;
  /** 割れた音では null（画面には出さない） */
  levelSdDb: number | null;
  harmonicsDb: number[] | null;
};

export type LongToneBreath = { audioId: string; durationSamples: number; edited: boolean; notes: LongToneNote[] };

export type LongToneSession = {
  id: string;
  startedAt: string;
  startMidi: number;
  bpm: number;
  referencePitchHz: number;
  sampleRate: number;
  mic: MicSettings;
  breaths: LongToneBreath[];
  dropouts: number;
  analysisVersion: number;
  appVersion: string;
};
