import type { FrameChunk } from '../../domain/audio/captureBuffer.ts';
import type { MicSettings } from '../../domain/model/mic.ts';

export type Unsubscribe = () => void;

/** マイクから届く音声。ワークレットが4096点ごとにチャンクを配る */
export interface CaptureStream {
  readonly sampleRate: number;
  onChunk(cb: (chunk: FrameChunk) => void): Unsubscribe;
  /** 今のフレーム番号（チャンクの frame と同じ時間軸） */
  currentFrame(): number;
  /** 4096点たまる前でも、たまっている分をすぐ送らせる（停止時に使う） */
  flush(): void;
}

export type OpenedMicrophone = {
  stream: CaptureStream;
  settings: MicSettings;
};

export interface Microphone {
  /** 自動補正3種をオフにして開く。拒否されたら MicPermissionDenied を投げる */
  open(): Promise<OpenedMicrophone>;
  close(): Promise<void>;
}

export class MicPermissionDenied extends Error {
  constructor(message = 'マイクの使用が許可されていません') {
    super(message);
    this.name = 'MicPermissionDenied';
  }
}
