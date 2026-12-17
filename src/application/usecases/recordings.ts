/** 録音の解析・保存・読み込み・削除（F-05、F-06、F-10） */
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import { DEFAULT_ANALYSIS, DEFAULT_SEGMENTATION, type AnalysisParams, type SegmentationParams } from '../../domain/model/params.ts';
import { clippedTakes, fromPcm16, toPcm16, type Recording } from '../../domain/model/recording.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import type { Analyzer } from '../ports/Analyzer.ts';
import type { Clock } from '../ports/Clock.ts';
import type { IdGenerator, RecordingRepository, StoredAnalysis } from '../ports/Repositories.ts';

export type OfficialParams = { analysis: AnalysisParams; segmentation: SegmentationParams };
export const OFFICIAL_PARAMS: OfficialParams = { analysis: DEFAULT_ANALYSIS, segmentation: DEFAULT_SEGMENTATION };

/** 収録した音声を区切って解析する */
export function analyzeCapture(
  analyzer: Analyzer,
  clock: Clock,
  rec: CapturedRecording,
  ctx: { note: WrittenNote; referencePitchHz: number },
  params: OfficialParams = OFFICIAL_PARAMS,
): Promise<AnalysisResult> {
  return analyzer.analyze(
    {
      key: `capture:${rec.startedAt.toISOString()}`,
      samples: rec.samples,
      sampleRate: rec.sampleRate,
      note: ctx.note,
      referencePitchHz: ctx.referencePitchHz,
      preRollFrameDb: rec.preRollFrameDb,
      computedAt: clock.now().toISOString(),
    },
    params,
  );
}

export type SaveContext = {
  note: WrittenNote;
  settingId: string | null;
  playingStyleId: string | null;
  referencePitchHz: number;
  memo?: string;
  appVersion: string;
};

/** 明示的に保存する（D8）。音声は全体を保存し、区切りの位置を持つ（D13） */
export async function saveRecording(
  deps: { repo: RecordingRepository; ids: IdGenerator },
  rec: CapturedRecording,
  analysis: AnalysisResult | null,
  ctx: SaveContext,
): Promise<Recording> {
  const id = deps.ids.newId();
  const audioId = deps.ids.newId();
  const takes = analysis ? analysis.takes.map((t) => t.take) : rec.takes;
  const recording: Recording = {
    id,
    createdAt: rec.startedAt.toISOString(),
    note: ctx.note,
    settingId: ctx.settingId,
    playingStyleId: ctx.playingStyleId,
    performer: 'self',
    source: 'mic',
    sameCondition: true,
    sampleRate: rec.sampleRate,
    durationSamples: rec.samples.length,
    audioId,
    takes,
    segmentationParams: DEFAULT_SEGMENTATION,
    preRollFrameDb: rec.preRollFrameDb,
    referencePitchHz: ctx.referencePitchHz,
    mic: rec.mic,
    clipped: { any: rec.clipped, takes: clippedTakes(rec.samples, takes) },
    dropouts: rec.dropouts,
    memo: ctx.memo ?? '',
    appVersion: ctx.appVersion,
  };
  const stored: StoredAnalysis | null = analysis ? { ...analysis, recordingId: id } : null;
  await deps.repo.save(recording, { id: audioId, sampleRate: rec.sampleRate, pcm16: toPcm16(rec.samples) }, stored);
  return recording;
}

export type LoadedRecording = { recording: Recording; samples: Float32Array; analysis: StoredAnalysis | null };

export async function loadRecording(repo: RecordingRepository, id: string): Promise<LoadedRecording | null> {
  const recording = await repo.get(id);
  if (!recording) return null;
  const audio = await repo.getAudio(recording.audioId);
  if (!audio) return null;
  return { recording, samples: fromPcm16(audio.pcm16), analysis: (await repo.getAnalysis(id)) ?? null };
}

/** 保存済みの録音を（解析結果がない・古い版なら）解析する */
export async function analysisFor(analyzer: Analyzer, clock: Clock, loaded: LoadedRecording, currentVersion: number): Promise<AnalysisResult> {
  if (loaded.analysis && loaded.analysis.analysisVersion === currentVersion) return loaded.analysis;
  const r = loaded.recording;
  return analyzer.analyze(
    { key: r.id, samples: loaded.samples, sampleRate: r.sampleRate, note: r.note, referencePitchHz: r.referencePitchHz, preRollFrameDb: r.preRollFrameDb, computedAt: clock.now().toISOString() },
    OFFICIAL_PARAMS,
  );
}
