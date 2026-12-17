import type { CancelSignal } from '../ports/CancelSignal.ts';
/** 検証ラボ：割り当てた吹き方の録音を順に解析し、条件・日ごとにまとめる（12 §12.6） */
import type { AnalysisResult, TakeMetrics } from '../../domain/model/analysis.ts';
import type { Recording } from '../../domain/model/recording.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import { judgeMetric, localDay, type Condition, type MetricJudgement, type TakeSample } from '../../domain/validation/adoption.ts';
import { LAB_METRICS, takeValues } from '../../domain/validation/labMetrics.ts';
import type { LabParams } from '../../domain/validation/paramsRange.ts';
import type { Analyzer } from '../ports/Analyzer.ts';
import type { Clock } from '../ports/Clock.ts';
import type { RecordingRepository } from '../ports/Repositories.ts';
import { fromPcm16 } from '../../domain/model/recording.ts';

export type Assignment = { note: WrittenNote; a: string | null; b: string | null; control: string | null };

export type LabTake = TakeSample & {
  recordingId: string;
  takeIndex: number;
  metrics: TakeMetrics;
};

export type LabRun = {
  takes: LabTake[];
  judgements: MetricJudgement[];
  /** recordingId → 解析結果（テイクの確認に使う。保存しない） */
  analyses: Map<string, AnalysisResult>;
};

export function conditionOf(rec: Recording, a: Assignment): Condition | null {
  if (!rec.playingStyleId) return null;
  if (rec.playingStyleId === a.a) return 'a';
  if (rec.playingStyleId === a.b) return 'b';
  if (rec.playingStyleId === a.control) return 'control';
  return null;
}

/** 対象の録音（音と割り当てで絞る） */
export async function labRecordings(repo: RecordingRepository, a: Assignment): Promise<Recording[]> {
  return (await repo.list(a.note)).filter((r) => conditionOf(r, a) !== null);
}

export function summarize(takes: LabTake[], analyses: Map<string, AnalysisResult>): LabRun {
  return { takes, analyses, judgements: LAB_METRICS.map((m) => judgeMetric(m.key, takes)) };
}

export async function runLabAnalysis(
  deps: { repo: RecordingRepository; analyzer: Analyzer; clock: Clock; tzOffsetMinutes: number },
  assignment: Assignment,
  params: LabParams,
  opts: { signal?: CancelSignal; onProgress?: (done: number, total: number) => void; analyzeMany?: (jobs: (() => Promise<void>)[]) => Promise<void> } = {},
): Promise<LabRun> {
  const recs = await labRecordings(deps.repo, assignment);
  const takes: LabTake[] = [];
  const analyses = new Map<string, AnalysisResult>();
  let done = 0;
  const jobs = recs.map((rec) => async () => {
    if (opts.signal?.aborted) throw new DOMExceptionLike('中断しました');
    const audio = await deps.repo.getAudio(rec.audioId);
    if (!audio) return;
    const result = await deps.analyzer.analyze(
      { key: rec.id, samples: fromPcm16(audio.pcm16), sampleRate: rec.sampleRate, note: rec.note, referencePitchHz: rec.referencePitchHz, preRollFrameDb: rec.preRollFrameDb, computedAt: deps.clock.now().toISOString() },
      params,
      { signal: opts.signal },
    );
    analyses.set(rec.id, result);
    const condition = conditionOf(rec, assignment)!;
    const day = localDay(rec.createdAt, deps.tzOffsetMinutes);
    result.takes.forEach((t) => takes.push({ day, condition, values: takeValues(t), recordingId: rec.id, takeIndex: t.takeIndex, metrics: t }));
    opts.onProgress?.(++done, recs.length);
  });
  opts.onProgress?.(0, recs.length);
  if (opts.analyzeMany) await opts.analyzeMany(jobs);
  else for (const j of jobs) await j();
  // 並べ方をそろえる（並行して計算しても結果が同じになるように）
  takes.sort((x, y) => x.recordingId.localeCompare(y.recordingId) || x.takeIndex - y.takeIndex);
  return summarize(takes, analyses);
}

class DOMExceptionLike extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AbortError';
  }
}
