import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { AudioData, PlayingStyle, Recording, Setting } from '../../domain/model/recording.ts';
import type { LongToneSession } from '../../domain/model/longtone.ts';
import type { WrittenNote } from '../../domain/music/note.ts';

export type StoredAnalysis = AnalysisResult & { recordingId: string };

export interface RecordingRepository {
  /** 録音・音声・解析結果を1トランザクションで保存する */
  save(rec: Recording, audio: AudioData, analysis: StoredAnalysis | null): Promise<void>;
  /** 新しい順 */
  list(note?: WrittenNote): Promise<Recording[]>;
  get(id: string): Promise<Recording | undefined>;
  getAudio(audioId: string): Promise<AudioData | undefined>;
  getAnalysis(recordingId: string): Promise<StoredAnalysis | undefined>;
  /** 録音・音声・解析結果・お手本の指定をまとめて消す */
  delete(id: string): Promise<void>;
}

/** ロングトーン用の画面の記録（15 §15.2） */
export interface LongToneRepository {
  /** 記録と、まだ保存していない音声を1トランザクションで保存する */
  save(session: LongToneSession, added: AudioData[]): Promise<void>;
  list(): Promise<LongToneSession[]>;
  getAudio(audioId: string): Promise<AudioData | undefined>;
  /** 記録と、そのすべての音声を消す */
  delete(id: string): Promise<void>;
}

export interface SettingRepository {
  list(): Promise<Setting[]>;
  save(s: Setting): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface PlayingStyleRepository {
  list(): Promise<PlayingStyle[]>;
  save(s: PlayingStyle): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface IdGenerator {
  newId(): string;
}
