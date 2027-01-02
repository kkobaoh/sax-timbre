import { describe, expect, it } from 'vitest';
import { FakeCaptureStream, ManualTimer } from '../testing/fakes.ts';
import { BreathRecorder, type CapturedBreath } from './breathRecorder.ts';

const FS = 8000, CHUNK = 800; // 0.1秒
function setup() {
  const stream = new FakeCaptureStream(FS, CHUNK);
  const timer = new ManualTimer();
  const rec = new BreathRecorder({ stream, timer });
  const breaths: CapturedBreath[] = [];
  rec.onBreath((b) => breaths.push(b));
  const feed = (sec: number, amp: number) => {
    for (let i = 0; i < Math.round(sec * 10); i++) stream.push((f) => amp * Math.sin((2 * Math.PI * 230 * f) / FS));
  };
  return { stream, timer, rec, breaths, feed };
}

describe('ひと息ごとの録音', () => {
  it('切れ間ごとに、吹いている所だけを渡す', () => {
    const { rec, breaths, feed } = setup();
    feed(1, 0.0005);
    rec.start();
    feed(1, 0.0005);
    feed(3, 0.3);
    feed(1, 0.0005);
    feed(2, 0.3);
    feed(1, 0.0005);
    expect(breaths.map((b) => Math.round((b.samples.length / FS) * 10) / 10)).toEqual([3, 2]);
    expect(Math.max(...breaths[0]!.samples.subarray(0, 200).map(Math.abs))).toBeGreaterThan(0.2);
  });

  it('60秒・3回を超えても止まらない', () => {
    const { rec, breaths, feed } = setup();
    rec.start();
    for (let i = 0; i < 6; i++) { feed(15, 0.3); feed(0.5, 0); }
    expect(breaths).toHaveLength(6);
    expect(rec.isCapturing).toBe(true);
  });

  it('終わるときに吹いていたら、そこまでを渡す。届いていない音声は待つ', async () => {
    const { rec, breaths, feed, stream } = setup();
    rec.start();
    feed(2, 0.3);
    stream.frame += 400; // まだ届いていない 400 点
    stream.onFlush = () => stream.push(0.3, 400);
    await rec.stop();
    expect(stream.flushCount).toBe(1);
    expect(breaths).toHaveLength(1);
    expect(breaths[0]!.samples.length).toBe(2 * FS + 400);
    expect(rec.isCapturing).toBe(false);
  });

  it('終わった後や始める前の音は渡さない。短い音も渡さない', async () => {
    const { rec, breaths, feed } = setup();
    feed(3, 0.3);
    feed(1, 0);
    rec.start();
    feed(1, 0.3);
    feed(1, 0);
    await rec.stop();
    feed(3, 0.3);
    feed(1, 0);
    expect(breaths).toEqual([]);
  });

  it('途切れは0で埋めて数える', () => {
    const { rec, breaths, feed, stream } = setup();
    rec.start();
    feed(1, 0.3);
    stream.push(0.3, CHUNK, { skipFrames: 400 });
    feed(1, 0.3);
    feed(1, 0);
    expect(rec.dropouts).toBe(1);
    expect(breaths[0]!.samples.length).toBe(Math.round(2.1 * FS) + 400);
  });
});
