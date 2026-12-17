import type { Unsubscribe } from './Microphone.ts';

/** Worker：チューナーとリアルタイム倍音（04 §4.5、4.6） */
export type RealtimeFrame = {
  /** 処理したチャンクの先頭フレーム */
  frame: number;
  /** 直近の有効値の中央値（Hz）。無効なら null */
  hz: number | null;
  /** 第1〜15倍音（全倍音合計に対する dB）。基音が無効なら null */
  harmonics: number[] | null;
};

export interface RealtimeAnalyzer {
  push(samples: Float32Array, sampleRate: number, frame: number): void;
  onFrame(cb: (f: RealtimeFrame) => void): Unsubscribe;
  reset(): void;
}
