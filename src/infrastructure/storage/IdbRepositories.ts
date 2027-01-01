import type { IdGenerator, LongToneRepository, PlayingStyleRepository, RecordingRepository, SettingRepository, StoredAnalysis } from '../../application/ports/Repositories.ts';
import type { AudioData, PlayingStyle, Recording, Setting } from '../../domain/model/recording.ts';
import type { LongToneSession } from '../../domain/model/longtone.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import { openSaxDb } from './db.ts';

export class IdbRecordingRepository implements RecordingRepository {
  async save(rec: Recording, audio: AudioData, analysis: StoredAnalysis | null): Promise<void> {
    const db = await openSaxDb();
    const tx = db.transaction(['recordings', 'audio', 'analyses'], 'readwrite');
    await Promise.all([
      tx.objectStore('recordings').put(rec as unknown as Recording & Record<string, unknown>),
      tx.objectStore('audio').put(audio),
      analysis ? tx.objectStore('analyses').put(analysis as unknown as StoredAnalysis & Record<string, unknown>) : Promise.resolve(),
      tx.done,
    ]);
  }

  async list(note?: WrittenNote): Promise<Recording[]> {
    const db = await openSaxDb();
    const all = (note
      ? await db.getAllFromIndex('recordings', 'note', note)
      : await db.getAll('recordings')) as unknown as Recording[];
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string): Promise<Recording | undefined> {
    return (await (await openSaxDb()).get('recordings', id)) as unknown as Recording | undefined;
  }

  async getAudio(audioId: string): Promise<AudioData | undefined> {
    return (await openSaxDb()).get('audio', audioId);
  }

  async getAnalysis(recordingId: string): Promise<StoredAnalysis | undefined> {
    return (await (await openSaxDb()).get('analyses', recordingId)) as unknown as StoredAnalysis | undefined;
  }

  async delete(id: string): Promise<void> {
    const db = await openSaxDb();
    const tx = db.transaction(['recordings', 'audio', 'analyses', 'references'], 'readwrite');
    const rec = (await tx.objectStore('recordings').get(id)) as unknown as Recording | undefined;
    if (rec) {
      await tx.objectStore('audio').delete(rec.audioId);
      const ref = await tx.objectStore('references').get(rec.note);
      if (ref?.recordingId === id) await tx.objectStore('references').delete(rec.note);
    }
    await tx.objectStore('analyses').delete(id);
    await tx.objectStore('recordings').delete(id);
    await tx.done;
  }
}

export class IdbLongToneRepository implements LongToneRepository {
  async save(session: LongToneSession, added: AudioData[]): Promise<void> {
    const tx = (await openSaxDb()).transaction(['longtones', 'audio'], 'readwrite');
    await Promise.all([
      tx.objectStore('longtones').put(session as LongToneSession & Record<string, unknown>),
      ...added.map((a) => tx.objectStore('audio').put(a)),
      tx.done,
    ]);
  }

  async list(): Promise<LongToneSession[]> {
    return (await (await openSaxDb()).getAllFromIndex('longtones', 'startedAt')) as unknown as LongToneSession[];
  }

  async getAudio(audioId: string): Promise<AudioData | undefined> {
    return (await openSaxDb()).get('audio', audioId);
  }

  async delete(id: string): Promise<void> {
    const tx = (await openSaxDb()).transaction(['longtones', 'audio'], 'readwrite');
    const s = (await tx.objectStore('longtones').get(id)) as unknown as LongToneSession | undefined;
    await Promise.all([...(s?.breaths ?? []).map((b) => tx.objectStore('audio').delete(b.audioId)), tx.objectStore('longtones').delete(id), tx.done]);
  }
}

export class IdbSettingRepository implements SettingRepository {
  async list(): Promise<Setting[]> {
    const all = (await (await openSaxDb()).getAll('settings')) as unknown as Setting[];
    return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async save(s: Setting): Promise<void> {
    await (await openSaxDb()).put('settings', s as unknown as Setting & Record<string, unknown>);
  }
  async delete(id: string): Promise<void> {
    await (await openSaxDb()).delete('settings', id);
  }
}

export class IdbPlayingStyleRepository implements PlayingStyleRepository {
  async list(): Promise<PlayingStyle[]> {
    const all = (await (await openSaxDb()).getAll('playingStyles')) as unknown as PlayingStyle[];
    return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async save(s: PlayingStyle): Promise<void> {
    await (await openSaxDb()).put('playingStyles', s as unknown as PlayingStyle & Record<string, unknown>);
  }
  async delete(id: string): Promise<void> {
    await (await openSaxDb()).delete('playingStyles', id);
  }
}

export class CryptoIdGenerator implements IdGenerator {
  newId(): string {
    return crypto.randomUUID();
  }
}
