export interface AudioPlayer {
  /** 再生する。最後まで再生するか stop されたら解決する */
  play(samples: Float32Array, sampleRate: number): Promise<void>;
  stop(): void;
}
