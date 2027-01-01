/** IndexedDB のスキーマと移行（07 §7.2） */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Preferences } from '../../domain/model/preferences.ts';

export const DB_NAME = 'sax-timbre';
export const DB_VERSION = 2;

/** 保存する値の型。各ストアの値の詳細は Idb*Repository で決める */
export interface SaxDb extends DBSchema {
  settings: { key: string; value: { id: string } & Record<string, unknown> };
  playingStyles: { key: string; value: { id: string } & Record<string, unknown> };
  recordings: {
    key: string;
    value: { id: string; note: string; createdAt: string } & Record<string, unknown>;
    indexes: { note: string; createdAt: string; noteCreatedAt: [string, string] };
  };
  audio: { key: string; value: { id: string; sampleRate: number; pcm16: ArrayBuffer } };
  analyses: { key: string; value: { recordingId: string; analysisVersion: number } & Record<string, unknown>; indexes: { analysisVersion: number } };
  longtones: { key: string; value: { id: string; startedAt: string } & Record<string, unknown>; indexes: { startedAt: string } };
  references: { key: string; value: { note: string; recordingId: string; assignedAt: string } };
  prefs: { key: string; value: Partial<Preferences> };
}

/** 版ごとの移行。oldVersion から順に適用する */
export function migrate(db: IDBPDatabase<SaxDb>, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore('settings', { keyPath: 'id' });
    db.createObjectStore('playingStyles', { keyPath: 'id' });
    const rec = db.createObjectStore('recordings', { keyPath: 'id' });
    rec.createIndex('note', 'note');
    rec.createIndex('createdAt', 'createdAt');
    rec.createIndex('noteCreatedAt', ['note', 'createdAt']);
    db.createObjectStore('audio', { keyPath: 'id' });
    const an = db.createObjectStore('analyses', { keyPath: 'recordingId' });
    an.createIndex('analysisVersion', 'analysisVersion');
    db.createObjectStore('references', { keyPath: 'note' });
    db.createObjectStore('prefs');
  }
  // 版2：ロングトーン用の画面の記録（15 §15.2）。今あるストアには触れない
  if (oldVersion < 2) db.createObjectStore('longtones', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
}

let opening: Promise<IDBPDatabase<SaxDb>> | null = null;

export function openSaxDb(): Promise<IDBPDatabase<SaxDb>> {
  opening ??= openDB<SaxDb>(DB_NAME, DB_VERSION, {
    upgrade: (db, oldVersion) => migrate(db, oldVersion),
    // 別のタブが新しい版を開こうとしたら、待たせないように閉じる。次に使うときに開き直す
    blocking: (_current, _blocked, event) => {
      (event.target as IDBDatabase).close();
      opening = null;
    },
  });
  return opening;
}

/** 端末の容量不足で消されないよう要求する（N-05）。結果を返す */
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}
