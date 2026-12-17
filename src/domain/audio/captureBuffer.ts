/**
 * 収録バッファ（04-audio-pipeline.md §4.0）。
 * ワークレットから届くチャンク（先頭のフレーム番号つき）を順に受け取り、
 * 指定したフレーム範囲の音声を取り出す。フレームが飛んだら「途切れ」として数える（N-04）。
 */
export type FrameChunk = {
  /** ワークレットが付ける通し番号 */
  seq: number;
  /** チャンク先頭のフレーム番号（AudioContext の currentFrame） */
  frame: number;
  samples: Float32Array;
};

export type Dropout = { atFrame: number; lostFrames: number };

export class CaptureBuffer {
  private readonly chunks: FrameChunk[] = [];
  private readonly dropoutList: Dropout[] = [];
  private lastSeq: number | null = null;
  private nextFrame: number | null = null;

  /** チャンクを追加する。途切れを検出したらその内容を返す */
  append(chunk: FrameChunk): Dropout | null {
    let dropout: Dropout | null = null;
    if (this.nextFrame !== null && this.lastSeq !== null) {
      const lostFrames = chunk.frame - this.nextFrame;
      if (lostFrames !== 0 || chunk.seq !== this.lastSeq + 1) {
        dropout = { atFrame: this.nextFrame, lostFrames };
        this.dropoutList.push(dropout);
      }
    }
    this.chunks.push(chunk);
    this.lastSeq = chunk.seq;
    this.nextFrame = chunk.frame + chunk.samples.length;
    return dropout;
  }

  /** 受け取った音声の終わり（次に来るはずのフレーム番号）。未受信なら null */
  get endFrame(): number | null {
    return this.nextFrame;
  }

  get dropouts(): readonly Dropout[] {
    return this.dropoutList;
  }

  /**
   * [from, to) のフレーム範囲を取り出す。届いていない部分（途切れ・未受信）は0で埋める。
   */
  slice(from: number, to: number): Float32Array {
    const out = new Float32Array(Math.max(0, to - from));
    for (const c of this.chunks) {
      const start = Math.max(from, c.frame);
      const end = Math.min(to, c.frame + c.samples.length);
      if (start >= end) continue;
      out.set(c.samples.subarray(start - c.frame, end - c.frame), start - from);
    }
    return out;
  }

  /** from より前のチャンクを捨てる（収録していないときにメモリを使い続けないため） */
  discardBefore(frame: number): void {
    while (this.chunks.length > 0) {
      const c = this.chunks[0]!;
      if (c.frame + c.samples.length > frame) break;
      this.chunks.shift();
    }
  }
}
