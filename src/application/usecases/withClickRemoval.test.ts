import { describe, expect, it } from 'vitest';
import { clickSamples } from '../../domain/metronome/click.ts';
import type { FrameChunk } from '../../domain/audio/captureBuffer.ts';
import type { CaptureStream } from '../ports/Microphone.ts';
import { CLICK_HOLD_SECONDS, withClickRemoval } from './withClickRemoval.ts';

const FS = 48000;
const N = 4096;

describe('withClickRemoval', () => {
  it('鳴っている間と止めた後しばらくだけ取り除き、番号とフレームはそのまま配る', () => {
    let push: (c: FrameChunk) => void = () => {};
    const inner: CaptureStream = { sampleRate: FS, onChunk: (cb) => { push = cb; return () => {}; }, currentFrame: () => 7, flush: () => {} };
    let audible = false;
    const stream = withClickRemoval(inner, () => audible);
    const got: { seq: number; frame: number; peak: number }[] = [];
    const off = stream.onChunk((c) => got.push({ seq: c.seq, frame: c.frame, peak: c.samples.reduce((a, v) => Math.max(a, Math.abs(v)), 0) }));
    const samples = new Float32Array(N);
    samples.set(clickSamples(FS, true).map((v) => v * 0.5), 1000);
    let seq = 0;
    const send = () => { push({ seq, frame: seq * N, samples }); seq++; };

    send();
    expect(got.at(-1)!.peak).toBeGreaterThan(0.45);
    audible = true;
    send();
    expect(got.at(-1)!.peak).toBeLessThan(0.002);
    audible = false;
    const hold = Math.floor((CLICK_HOLD_SECONDS * FS) / N);
    for (let i = 0; i < hold; i++) send();
    expect(got.at(-1)!.peak).toBeLessThan(0.002);
    send(); send();
    expect(got.at(-1)!.peak).toBeGreaterThan(0.45);

    expect(got.map((g) => g.seq)).toEqual(got.map((_, i) => i));
    expect(got.map((g) => g.frame)).toEqual(got.map((_, i) => i * N));
    expect(stream.currentFrame()).toBe(7);
    off();
    const n = got.length;
    send();
    expect(got).toHaveLength(n);
  });
});
