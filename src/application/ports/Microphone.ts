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
  /** 自動補正3種をオフにして開く。拒否されたら MicPermissionDenied、使えなければ MicUnavailable を投げる */
  open(): Promise<OpenedMicrophone>;
  close(): Promise<void>;
}

export class MicPermissionDenied extends Error {
  constructor(message = 'マイクの使用が許可されていません') {
    super(message);
    this.name = 'MicPermissionDenied';
  }
}

/** 拒否以外でマイクを使えない理由（03 §3.6） */
export type MicUnavailableReason = 'no-device' | 'in-use' | 'in-app-browser' | 'unsupported' | 'unknown';

export class MicUnavailable extends Error {
  readonly reason: MicUnavailableReason;

  constructor(reason: MicUnavailableReason) {
    super(`マイクを使えません（${reason}）`);
    this.name = 'MicUnavailable';
    this.reason = reason;
  }
}
