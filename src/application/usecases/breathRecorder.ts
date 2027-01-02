import { CaptureBuffer, type FrameChunk } from '../../domain/audio/captureBuffer.ts';
import { LONGTONE_SEGMENTATION } from '../../domain/model/longtone.ts';
import { clampBackground, frameLevels, percentile, Segmenter, type SegmentEvent } from '../../domain/segmentation/segmenter.ts';
import type { CaptureStream, Unsubscribe } from '../ports/Microphone.ts';
import type { Timer } from '../ports/Timer.ts';

export type CapturedBreath = { samples: Float32Array };

type Capture = { startFrame: number; nextFrame: number; segmenter: Segmenter; buffer: CaptureBuffer };

const STOP_TIMEOUT_MS = 1000;
/** 背景音の中央値を信じるのに要るフレームの数（100 ms分） */
const MIN_PRE_ROLL = 10;

/**
 * ロングトーン用の録音（15 §15.2、§15.3）。長さと回数の上限はなく、ひと息ごとに音声を渡す。
 * 吹いていない間の音声はためない
 */
export class BreathRecorder {
  private readonly listeners = new Set<(b: CapturedBreath) => void>();
  private readonly unsubscribe: Unsubscribe;
  private readonly params = LONGTONE_SEGMENTATION;
  private preRoll: number[] = [];
  private capture: Capture | null = null;
  private waiting: { frame: number; resolve: () => void } | null = null;
  private lost = 0;

  constructor(private readonly deps: { stream: CaptureStream; timer: Timer }) {
    this.unsubscribe = deps.stream.onChunk((c) => this.handle(c));
  }

  get isCapturing(): boolean {
    return this.capture !== null;
  }

  /** 始めてからの途切れの回数 */
  get dropouts(): number {
    return this.lost;
  }

  onBreath(cb: (b: CapturedBreath) => void): Unsubscribe {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  start(): void {
    if (this.capture) throw new Error('すでに録音中です');
    const bg = clampBackground(this.preRoll.length >= MIN_PRE_ROLL ? percentile(this.preRoll, 50) : -60, this.params);
    const startFrame = this.deps.stream.currentFrame();
    this.lost = 0;
    this.capture = { startFrame, nextFrame: startFrame, segmenter: new Segmenter(this.deps.stream.sampleRate, this.params, bg, { remeasureBackground: true }), buffer: new CaptureBuffer() };
  }

  /** 止める。吹いている途中なら、そこまでを渡す */
  async stop(): Promise<void> {
    const cap = this.capture;
    if (!cap) return;
    const end = this.deps.stream.currentFrame();
    if (cap.nextFrame < end) {
      const arrived = new Promise<void>((resolve) => { this.waiting = { frame: end, resolve }; });
      this.deps.stream.flush();
      await Promise.race([arrived, this.deps.timer.delay(STOP_TIMEOUT_MS)]);
      this.waiting = null;
    }
    if (this.capture !== cap) return;
    this.capture = null;
    this.deliver(cap, cap.segmenter.finish(cap.nextFrame - cap.startFrame));
  }

  dispose(): void {
    this.capture = null;
    this.waiting?.resolve();
    this.waiting = null;
    this.unsubscribe();
    this.listeners.clear();
  }

  private handle(chunk: FrameChunk): void {
    const fs = this.deps.stream.sampleRate;
    const cap = this.capture;
    if (!cap) {
      this.preRoll = [...this.preRoll, ...frameLevels(chunk.samples, fs, this.params.frameSec)].slice(-Math.round(1 / this.params.frameSec));
      return;
    }
    const end = chunk.frame + chunk.samples.length;
    if (end <= cap.nextFrame) return;
    if (cap.buffer.append(chunk)) this.lost++;
    // 途切れた分も数えて、区切りの位置を音声の位置にそろえる
    const events: SegmentEvent[] = [];
    if (chunk.frame > cap.nextFrame) events.push(...cap.segmenter.push(new Float32Array(chunk.frame - cap.nextFrame)));
    events.push(...cap.segmenter.push(chunk.samples.subarray(Math.max(0, cap.nextFrame - chunk.frame))));
    cap.nextFrame = end;
    this.deliver(cap, events);
    // 始まりは0.1秒たってから決まるので、吹いていない間も1秒分は残す
    const current = cap.segmenter.currentTakeStart;
    cap.buffer.discardBefore(current === null ? end - fs : cap.startFrame + current);
    if (this.waiting && end >= this.waiting.frame) this.waiting.resolve();
  }

  private deliver(cap: Capture, events: SegmentEvent[]): void {
    for (const e of events) {
      if (e.type !== 'take-ended' || !e.counted) continue;
      const breath = { samples: cap.buffer.slice(cap.startFrame + e.take.start, cap.startFrame + e.take.end) };
      for (const cb of this.listeners) cb(breath);
    }
  }
}
