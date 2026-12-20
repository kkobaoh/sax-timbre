import { describe, expect, it } from 'vitest';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import { toMicSettings } from '../../domain/model/mic.ts';
import { DEFAULT_SEGMENTATION } from '../../domain/model/params.ts';
import { FakeCaptureStream, FixedClock, ManualTimer } from '../testing/fakes.ts';
import { Recorder, type LevelReading } from './recorder.ts';

const FS = 1000; // 計算しやすいサンプルレート
const CH = 100;
const settings = toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });

function setup(opts = {}) {
  const stream = new FakeCaptureStream(FS, CH);
  const timer = new ManualTimer();
  const recorder = new Recorder({ stream, settings, clock: new FixedClock(), timer }, opts);
  return { stream, timer, recorder };
}

describe('Recorder：待機中', () => {
  it('チャンクごとに音量を知らせる', () => {
    const { stream, recorder } = setup();
    const levels: LevelReading[] = [];
    recorder.onLevel((l) => levels.push(l));
    stream.push(0.5);
    expect(levels).toHaveLength(1);
    expect(levels[0]!.peak).toBeCloseTo(0.5);
    expect(levels[0]!.rmsDb).toBeCloseTo(-6.02, 1);
    expect(levels[0]!.clipping).toBe(false);
  });

  it('音割れの警告は、最後の音割れから1.5秒間出し続ける', () => {
    const { stream, recorder } = setup();
    const clipping: boolean[] = [];
    recorder.onLevel((l) => clipping.push(l.clipping));
    stream.push(1.0); // 0〜0.1秒：音割れ
    for (let i = 0; i < 16; i++) stream.push(0.1); // 0.1〜1.7秒
    // 音割れのチャンクの終わり（0.1秒）から1.5秒後（1.6秒）まで警告
    expect(clipping.slice(0, 16).every(Boolean)).toBe(true);
    expect(clipping[16]).toBe(false);
  });

  it('直近3秒でいちばん大きかった音を保持する（試し吹き用）', () => {
    const { stream, recorder } = setup();
    const peaks: number[] = [];
    recorder.onLevel((l) => peaks.push(l.recentPeakDb));
    stream.push(0.5); // 0〜0.1秒：大きな音
    for (let i = 0; i < 30; i++) stream.push(0.1); // 0.1〜3.1秒
    expect(peaks[0]).toBeCloseTo(20 * Math.log10(0.5), 3);
    expect(peaks[29]).toBeCloseTo(20 * Math.log10(0.5), 3); // 3.0秒の時点ではまだ保持
    expect(peaks[30]).toBeCloseTo(20 * Math.log10(0.1), 3); // 3.1秒で忘れる
  });
});

describe('Recorder：収録', () => {
  it('開始から停止までの音声をフレーム単位で切り出す', async () => {
    const { stream, recorder } = setup();
    stream.push((f) => f / 10000); // 0〜99
    stream.frame = 150; // 開始の時点（チャンクの途中）
    recorder.start();
    stream.push((f) => f / 10000); // 100〜199
    stream.push((f) => f / 10000); // 200〜299
    stream.frame = 250;
    const rec = await recorder.stop();
    expect(rec.samples).toHaveLength(100);
    expect(rec.samples[0]).toBeCloseTo(0.015);
    expect(rec.samples[99]).toBeCloseTo(0.0249);
    expect(rec.sampleRate).toBe(FS);
    expect(rec.mic.allOff).toBe(true);
    expect(rec.startedAt.toISOString()).toBe('2026-12-17T10:15:30.000Z');
    expect(rec.reachedLimit).toBe(false);
    expect(recorder.isCapturing).toBe(false);
  });

  it('停止の時点でまだ届いていない分は、flush させて届くのを待つ', async () => {
    const { stream, recorder } = setup();
    recorder.start();
    stream.push(0.2); // 0〜99
    stream.frame = 130;
    stream.onFlush = () => stream.push(0.3, 30); // 残り30点
    const rec = await recorder.stop();
    expect(stream.flushCount).toBe(1);
    expect(rec.samples).toHaveLength(130);
    expect(rec.samples[129]).toBeCloseTo(0.3);
  });

  it('残りが届かなくても、待ち時間の上限で止まる（欠けた分は0）', async () => {
    const { stream, timer, recorder } = setup();
    recorder.start();
    stream.push(0.2);
    stream.frame = 130;
    const p = recorder.stop();
    timer.resolveAll();
    const rec = await p;
    expect(rec.samples).toHaveLength(130);
    expect(rec.samples[120]).toBe(0);
  });

  it('経過秒を知らせる', () => {
    const { stream, recorder } = setup();
    const progress: number[] = [];
    recorder.onProgress((s) => progress.push(s));
    stream.push();
    expect(progress).toEqual([]); // 待機中は知らせない
    recorder.start();
    stream.push();
    stream.push();
    expect(progress).toEqual([0.1, 0.2]);
  });

  it('上限に達したら自動で止まり、上限ちょうどの長さになる', () => {
    const { stream, recorder } = setup({ maxSeconds: 0.25 });
    let auto: { length: number; reachedLimit: boolean } | null = null;
    recorder.onAutoStop((r) => (auto = { length: r.samples.length, reachedLimit: r.reachedLimit }));
    recorder.start();
    stream.push();
    stream.push();
    expect(auto).toBeNull();
    stream.push();
    expect(auto).toEqual({ length: 250, reachedLimit: true });
    expect(recorder.isCapturing).toBe(false);
  });

  it('収録範囲の音割れを記録する。開始前の音割れは含めない', async () => {
    const { stream, recorder } = setup();
    stream.push(1.0);
    recorder.start();
    stream.push(0.1);
    stream.frame = 200;
    expect((await recorder.stop()).clipped).toBe(false);

    recorder.start();
    stream.push(0.1);
    stream.push((f) => (f === 350 ? -1 : 0.1));
    stream.frame = 400;
    expect((await recorder.stop()).clipped).toBe(true);
  });

  it('収録中の途切れを数える。待機中の途切れは数えない', async () => {
    const { stream, recorder } = setup();
    stream.push();
    stream.push(0.1, CH, { skipFrames: 50 }); // 待機中の途切れ
    recorder.start();
    stream.push();
    stream.push(0.1, CH, { skipFrames: 20 });
    stream.push();
    const rec = await recorder.stop();
    expect(rec.dropouts).toBe(1);
  });

  it('音量の時間変化をチャンクごとに残す', async () => {
    const { stream, recorder } = setup();
    recorder.start();
    stream.push(0.5);
    stream.push(0.05);
    const rec = await recorder.stop();
    expect(rec.levelTrack.map((p) => p.t)).toEqual([0, 0.1]);
    expect(rec.levelTrack[0]!.rmsDb).toBeCloseTo(-6.02, 1);
    expect(rec.levelTrack[1]!.rmsDb).toBeCloseTo(-26.02, 1);
  });

  it('中止すると収録を捨てて待機に戻り、もう一度始められる', () => {
    const { stream, recorder } = setup();
    recorder.start();
    stream.push();
    recorder.cancel();
    expect(recorder.isCapturing).toBe(false);
    expect(() => recorder.start()).not.toThrow();
  });

  it('収録していないのに停止するとエラー', async () => {
    const { recorder } = setup();
    await expect(recorder.stop()).rejects.toThrow('収録していません');
  });
});

describe('Recorder：テイクの数え上げ（RV）', () => {
  const SEG = { ...DEFAULT_SEGMENTATION, frameSec: 0.01, minTakeSec: 0.3, onsetHoldSec: 0.02, offsetHoldSec: 0.03, targetTakes: 2 };

  it('目標のテイク数がそろったら自動で止まり、テイクの位置と直前の背景音を残す', () => {
    const { stream, recorder } = setup({ segmentation: SEG });
    const progress: number[] = [];
    let rec: CapturedRecording | null = null;
    recorder.onTakes((p) => progress.push(p.counted.length));
    recorder.onAutoStop((r) => (rec = r));
    for (let i = 0; i < 10; i++) stream.push(0.001); // 待機中の背景音 −60 dBFS
    recorder.start();
    const loud = () => stream.push(0.5);
    const quiet = () => stream.push(0.001);
    loud(); loud(); loud(); loud(); quiet(); // 1回目 0.4秒
    loud(); loud(); quiet(); // 短すぎる 0.2秒
    expect(recorder.isCapturing).toBe(true);
    loud(); loud(); loud(); loud(); quiet(); // 2回目
    expect(rec).not.toBeNull();
    const r = rec as unknown as CapturedRecording;
    expect(r.takes).toEqual([{ start: 0, end: 400 }, { start: 800, end: 1200 }]);
    expect(r.reachedTargetTakes).toBe(true);
    expect(r.preRollFrameDb).toHaveLength(100);
    expect(r.preRollFrameDb[0]).toBeCloseTo(-60, 0);
    expect(progress.at(-1)).toBe(2);
  });

  it('区切りを指定しなければテイクは数えない（R1）', async () => {
    const { stream, recorder } = setup();
    recorder.start();
    stream.push(0.5);
    const r = await recorder.stop();
    expect(r.takes).toEqual([]);
    expect(r.reachedTargetTakes).toBe(false);
  });
});
