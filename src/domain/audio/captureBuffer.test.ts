import { describe, expect, it } from 'vitest';
import { CaptureBuffer, type FrameChunk } from './captureBuffer.ts';

const chunk = (seq: number, frame: number, n = 4, base = frame): FrameChunk => ({
  seq,
  frame,
  samples: Float32Array.from({ length: n }, (_, i) => base + i),
});

describe('CaptureBuffer', () => {
  it('連続したチャンクから任意の範囲を取り出せる', () => {
    const b = new CaptureBuffer();
    b.append(chunk(0, 100));
    b.append(chunk(1, 104));
    b.append(chunk(2, 108));
    expect(Array.from(b.slice(102, 110))).toEqual([102, 103, 104, 105, 106, 107, 108, 109]);
    expect(b.endFrame).toBe(112);
    expect(b.dropouts).toEqual([]);
  });

  it('フレームが飛んだら途切れとして数え、欠けた部分は0で埋める', () => {
    const b = new CaptureBuffer();
    b.append(chunk(0, 0));
    expect(b.append(chunk(1, 6))).toEqual({ atFrame: 4, lostFrames: 2 });
    expect(b.dropouts).toHaveLength(1);
    expect(Array.from(b.slice(2, 8))).toEqual([2, 3, 0, 0, 6, 7]);
  });

  it('通し番号が飛んだら（フレームが続いていても）途切れとして数える', () => {
    const b = new CaptureBuffer();
    b.append(chunk(0, 0));
    expect(b.append(chunk(2, 4))).toEqual({ atFrame: 4, lostFrames: 0 });
  });

  it('最初のチャンクは途切れにしない。まだ届いていない範囲は0', () => {
    const b = new CaptureBuffer();
    expect(b.endFrame).toBeNull();
    expect(b.append(chunk(5, 1000))).toBeNull();
    expect(Array.from(b.slice(1002, 1006))).toEqual([1002, 1003, 0, 0]);
  });

  it('範囲が逆や空なら空の配列', () => {
    const b = new CaptureBuffer();
    b.append(chunk(0, 0));
    expect(b.slice(3, 3)).toHaveLength(0);
    expect(b.slice(3, 1)).toHaveLength(0);
  });

  it('指定より前のチャンクを捨てられる', () => {
    const b = new CaptureBuffer();
    b.append(chunk(0, 0));
    b.append(chunk(1, 4));
    b.append(chunk(2, 8));
    b.discardBefore(5);
    expect(Array.from(b.slice(0, 12))).toEqual([0, 0, 0, 0, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(b.endFrame).toBe(12);
  });
});
