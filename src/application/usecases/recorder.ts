import { CaptureBuffer, type FrameChunk } from '../../domain/audio/captureBuffer.ts';
import { measureLevel, type Level } from '../../domain/audio/level.ts';
import { MAX_CAPTURE_SECONDS, type CapturedRecording } from '../../domain/model/capture.ts';
import type { SegmentationParams } from '../../domain/model/params.ts';
import { PeakHold, peakDbfs } from '../../domain/audio/headroom.ts';
import { clampBackground, frameLevels, percentile, Segmenter, type Take } from '../../domain/segmentation/segmenter.ts';
import type { MicSettings } from '../../domain/model/mic.ts';
import type { Clock } from '../ports/Clock.ts';
import type { CaptureStream, Unsubscribe } from '../ports/Microphone.ts';
import type { Timer } from '../ports/Timer.ts';

export type LevelReading = Level & {
  /** 直近 clipHoldSeconds 秒のうちに音割れがあったか（警告を読める時間だけ出し続ける） */
  clipping: boolean;
  /** 直近 peakHoldSeconds 秒でいちばん大きかった音（dBFS）。試し吹きで上限までの余裕を読むため */
  recentPeakDb: number;
};

export type RecorderOptions = {
  maxSeconds?: number;
  clipHoldSeconds?: number;
  /** 直近の最大ピークを保持する秒数 */
  peakHoldSeconds?: number;
  /** 停止後、残りの音声が届くのを待つ上限 */
  stopTimeoutMs?: number;
  /** 収録中にテイクを数え、目標数で自動停止する（RV）。null なら手動停止のみ（R1） */
  segmentation?: SegmentationParams | null;
};

/** 収録中のテイクの数え上げ（画面表示用） */
export type TakeProgress = {
  counted: Take[];
  /** 吹いている最中のテイクの始まり（サンプル位置）と経過秒 */
  current: { start: number; seconds: number } | null;
  /** 直前に「短すぎて数えなかった」テイク */
  lastTooShort: Take | null;
  target: number;
};

type Capture = {
  startFrame: number;
  maxFrames: number;
  startedAt: Date;
  buffer: CaptureBuffer;
  clipped: boolean;
  levelTrack: { t: number; rmsDb: number }[];
  preRollFrameDb: number[];
  segmenter: Segmenter | null;
  lastTooShort: Take | null;
};

/**
 * 収録（F-01〜F-03、R1：手動の開始・停止、上限60秒）。
 * マイクがオンの間はチャンクごとに音量を知らせ、start〜stop の間の音声をフレーム単位で切り出す。
 */
export class Recorder {
  private readonly levelListeners = new Set<(r: LevelReading) => void>();
  private readonly progressListeners = new Set<(seconds: number) => void>();
  private readonly autoStopListeners = new Set<(rec: CapturedRecording) => void>();
  private readonly unsubscribe: Unsubscribe;
  private readonly maxSeconds: number;
  private readonly clipHoldFrames: number;
  private readonly stopTimeoutMs: number;
  private lastClipEnd: number | null = null;
  private readonly peakHold: PeakHold;
  private capture: Capture | null = null;
  private waitingForFrame: { frame: number; resolve: () => void } | null = null;
  private readonly takeListeners = new Set<(p: TakeProgress) => void>();
  private readonly segmentation: SegmentationParams | null;
  /** 直近1秒のフレームのレベル（録音開始直前の背景音に使う） */
  private recentFrameDb: number[] = [];

  constructor(
    private readonly deps: { stream: CaptureStream; settings: MicSettings; clock: Clock; timer: Timer },
    opts: RecorderOptions = {},
  ) {
    this.maxSeconds = opts.maxSeconds ?? MAX_CAPTURE_SECONDS;
    this.clipHoldFrames = Math.round((opts.clipHoldSeconds ?? 1.5) * deps.stream.sampleRate);
    this.stopTimeoutMs = opts.stopTimeoutMs ?? 1000;
    this.peakHold = new PeakHold(Math.round((opts.peakHoldSeconds ?? 3) * deps.stream.sampleRate));
    this.segmentation = opts.segmentation ?? null;
    this.unsubscribe = deps.stream.onChunk((c) => this.handleChunk(c));
  }

  get sampleRate(): number {
    return this.deps.stream.sampleRate;
  }

  get micSettings(): MicSettings {
    return this.deps.settings;
  }

  get isCapturing(): boolean {
    return this.capture !== null;
  }

  onLevel(cb: (r: LevelReading) => void): Unsubscribe {
    this.levelListeners.add(cb);
    return () => this.levelListeners.delete(cb);
  }

  /** 収録中の経過秒 */
  onProgress(cb: (seconds: number) => void): Unsubscribe {
    this.progressListeners.add(cb);
    return () => this.progressListeners.delete(cb);
  }

  /** 上限に達して自動で止まったとき */
  onAutoStop(cb: (rec: CapturedRecording) => void): Unsubscribe {
    this.autoStopListeners.add(cb);
    return () => this.autoStopListeners.delete(cb);
  }

  /** 収録中のテイクの数え上げ（segmentation を指定したときだけ） */
  onTakes(cb: (p: TakeProgress) => void): Unsubscribe {
    this.takeListeners.add(cb);
    return () => this.takeListeners.delete(cb);
  }

  start(): void {
    if (this.capture) throw new Error('すでに収録中です');
    const preRoll = [...this.recentFrameDb];
    let segmenter: Segmenter | null = null;
    if (this.segmentation) {
      const p = this.segmentation;
      // 収録中は全体のパーセンタイルが取れないので、直前の中央値（それもなければ −60 dBFS）を使う。
      // 保存後の解析では、指定の求め方で区切り直す
      const bg = clampBackground(preRoll.length ? percentile(preRoll, 50) : -60, p);
      segmenter = new Segmenter(this.sampleRate, p, bg);
    }
    this.capture = {
      preRollFrameDb: preRoll,
      segmenter,
      lastTooShort: null,
      startFrame: this.deps.stream.currentFrame(),
      maxFrames: Math.round(this.maxSeconds * this.sampleRate),
      startedAt: this.deps.clock.now(),
      buffer: new CaptureBuffer(),
      clipped: false,
      levelTrack: [],
    };
  }

  /** 停止して、開始から停止までの音声を返す */
  async stop(): Promise<CapturedRecording> {
    const cap = this.capture;
    if (!cap) throw new Error('収録していません');
    const stopFrame = Math.min(this.deps.stream.currentFrame(), cap.startFrame + cap.maxFrames);
    if ((cap.buffer.endFrame ?? -Infinity) < stopFrame) {
      const arrived = new Promise<void>((resolve) => {
        this.waitingForFrame = { frame: stopFrame, resolve };
      });
      this.deps.stream.flush();
      await Promise.race([arrived, this.deps.timer.delay(this.stopTimeoutMs)]);
      this.waitingForFrame = null;
    }
    // 待っている間に上限で自動停止していたら、その結果に合わせる
    if (this.capture !== cap) throw new Error('収録はすでに終わっています');
    return this.finish(cap, stopFrame, false);
  }

  /** 収録を捨てて待機に戻る */
  cancel(): void {
    this.capture = null;
    this.waitingForFrame = null;
  }

  dispose(): void {
    this.cancel();
    this.unsubscribe();
    this.levelListeners.clear();
    this.progressListeners.clear();
    this.autoStopListeners.clear();
    this.takeListeners.clear();
  }

  private handleChunk(chunk: FrameChunk): void {
    const level = measureLevel(chunk.samples);
    const chunkEnd = chunk.frame + chunk.samples.length;
    if (level.clipped) this.lastClipEnd = chunkEnd;
    const clipping = this.lastClipEnd !== null && chunkEnd - this.lastClipEnd <= this.clipHoldFrames;
    const recentPeakDb = peakDbfs(this.peakHold.push(chunkEnd, level.peak));
    for (const cb of this.levelListeners) cb({ ...level, clipping, recentPeakDb });

    const cap = this.capture;
    if (!cap) {
      if (this.segmentation) {
        const fps = Math.round(1 / this.segmentation.frameSec);
        this.recentFrameDb = [...this.recentFrameDb, ...frameLevels(chunk.samples, this.sampleRate, this.segmentation.frameSec)].slice(-fps);
      }
      return;
    }
    const limit = cap.startFrame + cap.maxFrames;
    if (chunkEnd <= cap.startFrame) return;

    cap.buffer.append(chunk);
    const from = Math.max(cap.startFrame, chunk.frame);
    const to = Math.min(limit, chunkEnd);
    if (from < to) {
      const part = measureLevel(chunk.samples.subarray(from - chunk.frame, to - chunk.frame));
      if (part.clipped) cap.clipped = true;
      cap.levelTrack.push({ t: (from - cap.startFrame) / this.sampleRate, rmsDb: part.rmsDb });
    }

    const captured = Math.min(chunkEnd, limit) - cap.startFrame;
    for (const cb of this.progressListeners) cb(captured / this.sampleRate);

    let targetReachedAt: number | null = null;
    if (cap.segmenter && from < to) {
      const seg = cap.segmenter;
      for (const e of seg.push(chunk.samples.subarray(from - chunk.frame, to - chunk.frame))) {
        if (e.type === 'take-ended') cap.lastTooShort = e.counted ? null : e.take;
        if (e.type === 'take-started') cap.lastTooShort = null;
      }
      const target = this.segmentation!.targetTakes;
      const progress: TakeProgress = {
        counted: [...seg.takes],
        current: seg.currentTakeStart === null ? null : { start: seg.currentTakeStart, seconds: (captured - seg.currentTakeStart) / this.sampleRate },
        lastTooShort: cap.lastTooShort,
        target,
      };
      for (const cb of this.takeListeners) cb(progress);
      if (seg.takes.length >= target && !this.waitingForFrame) targetReachedAt = cap.startFrame + captured;
    }
    if (targetReachedAt !== null) {
      const rec = this.finish(cap, targetReachedAt, false);
      for (const cb of this.autoStopListeners) cb(rec);
      return;
    }

    if (this.waitingForFrame && chunkEnd >= this.waitingForFrame.frame) this.waitingForFrame.resolve();
    if (chunkEnd >= limit && !this.waitingForFrame) {
      const rec = this.finish(cap, limit, true);
      for (const cb of this.autoStopListeners) cb(rec);
    }
  }

  private finish(cap: Capture, stopFrame: number, reachedLimit: boolean): CapturedRecording {
    this.capture = null;
    const end = Math.max(stopFrame, cap.startFrame);
    return {
      startedAt: cap.startedAt,
      sampleRate: this.sampleRate,
      samples: cap.buffer.slice(cap.startFrame, end),
      mic: this.deps.settings,
      clipped: cap.clipped,
      dropouts: cap.buffer.dropouts.filter((d) => d.atFrame < end).length,
      reachedLimit,
      levelTrack: cap.levelTrack.filter((p) => p.t < (end - cap.startFrame) / this.sampleRate),
      preRollFrameDb: cap.preRollFrameDb,
      takes: cap.segmenter ? cap.segmenter.takes.filter((t) => t.end <= end - cap.startFrame) : [],
      reachedTargetTakes: cap.segmenter !== null && cap.segmenter.takes.length >= this.segmentation!.targetTakes,
    };
  }
}
