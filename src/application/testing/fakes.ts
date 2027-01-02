/** ユースケースのテスト用の偽物のポート（本体からは読み込まない） */
import type { FrameChunk } from '../../domain/audio/captureBuffer.ts';
import type { AudioFileExporter } from '../ports/AudioFileExporter.ts';
import type { Clock } from '../ports/Clock.ts';
import type { CaptureStream } from '../ports/Microphone.ts';
import type { Timer } from '../ports/Timer.ts';

export class FakeCaptureStream implements CaptureStream {
  frame = 0;
  flushCount = 0;
  /** flush されたときに送るチャンク（停止時の残りを再現する） */
  onFlush: (() => void) | null = null;
  private readonly listeners = new Set<(c: FrameChunk) => void>();
  private seq = 0;

  constructor(readonly sampleRate = 48000, readonly chunkFrames = 4096) {}

  onChunk(cb: (c: FrameChunk) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  currentFrame() {
    return this.frame;
  }

  flush() {
    this.flushCount++;
    this.onFlush?.();
  }

  /** 次のチャンクを送る。値は fill（またはフレーム番号から決まる関数） */
  push(fill: number | ((frame: number) => number) = 0.1, n = this.chunkFrames, opts: { skipFrames?: number } = {}) {
    const start = this.nextFrame + (opts.skipFrames ?? 0);
    const samples = Float32Array.from({ length: n }, (_, i) => (typeof fill === 'number' ? fill : fill(start + i)));
    const chunk = { seq: this.seq++, frame: start, samples };
    this.nextFrame = start + n;
    this.frame = this.nextFrame;
    for (const cb of this.listeners) cb(chunk);
    return chunk;
  }

  private nextFrame = 0;
}

export class FixedClock implements Clock {
  constructor(public current = new Date('2026-12-17T10:15:30Z')) {}
  now() {
    return this.current;
  }
}

/** delay は resolveAll() を呼ぶまで解決しない */
export class ManualTimer implements Timer {
  private pending: (() => void)[] = [];
  delay() {
    return new Promise<void>((r) => this.pending.push(r));
  }
  resolveAll() {
    for (const r of this.pending.splice(0)) r();
  }
}

export class RecordingExporter implements AudioFileExporter {
  calls: { fileName: string; samples: Float32Array; sampleRate: number }[] = [];
  async exportWav(fileName: string, samples: Float32Array, sampleRate: number) {
    this.calls.push({ fileName, samples, sampleRate });
  }
  pcmCalls: { fileName: string; parts: ArrayBuffer[]; sampleRate: number }[] = [];
  async exportPcm16(fileName: string, parts: ArrayBuffer[], sampleRate: number) {
    this.pcmCalls.push({ fileName, parts, sampleRate });
  }
}

import type { AudioData, Recording } from '../../domain/model/recording.ts';
import type { IdGenerator, RecordingRepository, StoredAnalysis } from '../ports/Repositories.ts';

export class SequentialIds implements IdGenerator {
  private n = 0;
  newId() {
    return `id-${++this.n}`;
  }
}

export class InMemoryRecordingRepository implements RecordingRepository {
  recordings = new Map<string, Recording>();
  audio = new Map<string, AudioData>();
  analyses = new Map<string, StoredAnalysis>();
  async save(r: Recording, a: AudioData, an: StoredAnalysis | null) {
    this.recordings.set(r.id, r);
    this.audio.set(a.id, a);
    if (an) this.analyses.set(r.id, an);
  }
  async list(note?: string) {
    return [...this.recordings.values()].filter((r) => !note || r.note === note).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async get(id: string) {
    return this.recordings.get(id);
  }
  async getAudio(id: string) {
    return this.audio.get(id);
  }
  async getAnalysis(id: string) {
    return this.analyses.get(id);
  }
  async delete(id: string) {
    const r = this.recordings.get(id);
    if (r) this.audio.delete(r.audioId);
    this.recordings.delete(id);
    this.analyses.delete(id);
  }
}

import type { LongToneSession } from '../../domain/model/longtone.ts';
import type { LongToneRepository } from '../ports/Repositories.ts';

export class InMemoryLongToneRepository implements LongToneRepository {
  sessions = new Map<string, LongToneSession>();
  audio = new Map<string, AudioData>();
  /** true の間は保存に失敗する（容量不足の再現） */
  full = false;
  async save(s: LongToneSession, added: AudioData[]) {
    if (this.full) throw new Error('QuotaExceededError');
    this.sessions.set(s.id, s);
    for (const a of added) this.audio.set(a.id, a);
  }
  async list() {
    return [...this.sessions.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }
  async getAudio(id: string) {
    return this.audio.get(id);
  }
  async delete(id: string) {
    for (const b of this.sessions.get(id)?.breaths ?? []) this.audio.delete(b.audioId);
    this.sessions.delete(id);
  }
}
