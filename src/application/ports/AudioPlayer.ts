export interface AudioPlayer {
  /** 再生する（range はサンプル位置の範囲）。最後まで再生するか stop されたら解決する */
  play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>;
  stop(): void;
}
