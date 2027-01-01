import { mergeWithPrevious, splitAt, type BreathAnalysis, type BreathReuse } from '../../domain/longtone/analyzeBreath.ts';
import { previousNotes, type PreviousNote } from '../../domain/longtone/previous.ts';
import { LONGTONE_VERSION, type LongToneBreath, type LongToneSession } from '../../domain/model/longtone.ts';
import type { MicSettings } from '../../domain/model/mic.ts';
import { fromPcm16, toPcm16, type AudioData } from '../../domain/model/recording.ts';
import type { LongToneAnalyzer } from '../ports/LongToneAnalyzer.ts';
import type { IdGenerator, LongToneRepository } from '../ports/Repositories.ts';
import type { CapturedBreath } from './breathRecorder.ts';

export type PracticeContext = {
  startedAt: Date;
  startMidi: number;
  bpm: number;
  referencePitchHz: number;
  sampleRate: number;
  mic: MicSettings;
  appVersion: string;
};

export type NoteAudio = { samples: Float32Array; sampleRate: number };

/** ロングトーンの1回分（15-longtone.md）：ひと息ごとの解析と保存、前回との対応、分け方の直し */
export class LongTonePractice {
  /** 変わるたびに新しいオブジェクトになる */
  session: LongToneSession;
  /** 保存できていない音声がある */
  saveFailed = false;
  /** 計算できなかったひと息の数 */
  failedBreaths = 0;
  /** 高さの列（直しと表示に使う。保存しない）。breaths と同じ並び */
  private analyses: Pick<BreathAnalysis, 'track' | 'midi'>[] = [];
  private unsaved: AudioData[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: { analyzer: LongToneAnalyzer; repo: LongToneRepository; ids: IdGenerator }, ctx: PracticeContext) {
    this.session = {
      id: deps.ids.newId(), startedAt: ctx.startedAt.toISOString(), startMidi: ctx.startMidi, bpm: ctx.bpm, referencePitchHz: ctx.referencePitchHz,
      sampleRate: ctx.sampleRate, mic: ctx.mic, breaths: [], dropouts: 0, analysisVersion: LONGTONE_VERSION, appVersion: ctx.appVersion,
    };
  }

  /** ひと息を加える。オクターブを決めるのに前の音が要るので、1つずつ順に計算する */
  addBreath(b: CapturedBreath): void {
    void this.enqueue(async () => {
      let r: BreathAnalysis;
      try {
        r = await this.analyze(b.samples, this.session.breaths.length, this.session);
      } catch {
        this.failedBreaths++;
        return;
      }
      if (r.notes.length === 0) return;
      const audioId = this.deps.ids.newId();
      this.unsaved.push({ id: audioId, sampleRate: this.session.sampleRate, pcm16: toPcm16(b.samples) });
      this.analyses.push({ track: r.track, midi: r.midi });
      this.session = { ...this.session, breaths: [...this.session.breaths, { audioId, durationSamples: b.samples.length, edited: false, notes: r.notes }] };
      await this.save();
    });
  }

  /** これまでに加えた分の計算と保存が終わるまで待つ */
  settled(): Promise<void> {
    return this.queue;
  }

  recordDropouts(dropouts: number): Promise<void> {
    return this.enqueue(async () => {
      if (dropouts === this.session.dropouts) return;
      this.session = { ...this.session, dropouts };
      if (this.session.breaths.length > 0) await this.save();
    });
  }

  /** ひと息の高さの列（実音のMIDI番号）と、その1つ目の時刻・間隔（サンプル） */
  pitchOf(breath: number): { midi: (number | null)[]; hop: number; first: number } {
    const a = this.analyses[breath]!;
    return { midi: a.midi, hop: a.track.hop, first: a.track.window / 2 };
  }

  async loadPrevious(): Promise<Map<number, PreviousNote>> {
    return previousNotes(await this.deps.repo.list(), this.session);
  }

  async audioOf(audioId: string): Promise<NoteAudio | null> {
    const a = this.unsaved.find((x) => x.id === audioId) ?? (await this.deps.repo.getAudio(audioId));
    return a ? { samples: fromPcm16(a.pcm16), sampleRate: a.sampleRate } : null;
  }

  /** 前の音とつなげる。できなければ false */
  merge(breath: number, note: number): Promise<boolean> {
    return this.edit(breath, (b) => mergeWithPrevious(b.notes, note));
  }

  /** at（ひと息の中のサンプル位置）で分ける。できなければ false */
  split(breath: number, note: number, at: number): Promise<boolean> {
    return this.edit(breath, (b) => splitAt(b.notes, note, at, this.session.sampleRate));
  }

  /** 始めの音を変え、すべてのひと息を計算し直す。手で直したひと息の分け目は残す */
  changeStart(startMidi: number): Promise<void> {
    return this.enqueue(async () => {
      let next: LongToneSession = { ...this.session, startMidi, breaths: [] };
      const analyses: typeof this.analyses = [];
      for (const [i, b] of this.session.breaths.entries()) {
        const r = await this.recompute(b, i, next, b.edited ? bounds(b) : undefined);
        analyses.push({ track: r.track, midi: r.midi });
        next = { ...next, breaths: [...next.breaths, { ...b, notes: r.notes }] };
      }
      this.analyses = analyses;
      this.session = next;
      await this.save();
    });
  }

  async remove(): Promise<void> {
    await this.settled();
    await this.deps.repo.delete(this.session.id);
    this.unsaved = [];
  }

  private edit(index: number, change: (b: LongToneBreath) => number[] | null): Promise<boolean> {
    return this.enqueue(async () => {
      const b = this.session.breaths[index];
      const next = b && change(b);
      if (!next) return false;
      const r = await this.recompute(b, index, this.session, next);
      this.analyses[index] = { track: r.track, midi: r.midi };
      this.session = { ...this.session, breaths: this.session.breaths.map((x, i) => (i === index ? { ...x, edited: true, notes: r.notes } : x)) };
      await this.save();
      return true;
    });
  }

  private async recompute(b: LongToneBreath, index: number, session: LongToneSession, edited?: number[]): Promise<BreathAnalysis> {
    const audio = await this.audioOf(b.audioId);
    if (!audio) throw new Error('音声が見つかりません');
    return this.analyze(audio.samples, index, session, { track: this.analyses[index]!.track, bounds: edited });
  }

  private analyze(samples: Float32Array, index: number, session: LongToneSession, reuse?: BreathReuse): Promise<BreathAnalysis> {
    const before = session.breaths.slice(0, index).flatMap((b) => b.notes.map((n) => n.targetMidi)).filter((m) => m !== null);
    return this.deps.analyzer.analyze(samples, session.sampleRate, { start: session.startMidi, previous: before.at(-1) ?? null, referencePitchHz: session.referencePitchHz }, reuse);
  }

  private async save(): Promise<void> {
    const added = this.unsaved;
    try {
      await this.deps.repo.save(this.session, added);
      this.unsaved = this.unsaved.filter((a) => !added.includes(a));
      this.saveFailed = false;
    } catch {
      this.saveFailed = true;
    }
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }
}

const bounds = (b: LongToneBreath) => [...b.notes.map((n) => n.start), b.notes.at(-1)!.end];
