/** セッティングと吹き方の登録（F-08） */
import type { PlayingStyle, Setting } from '../../domain/model/recording.ts';
import type { Clock } from '../ports/Clock.ts';
import type { IdGenerator, PlayingStyleRepository, SettingRepository } from '../ports/Repositories.ts';

export type SettingInput = Omit<Setting, 'id' | 'createdAt' | 'updatedAt'>;

export async function saveSetting(deps: { repo: SettingRepository; ids: IdGenerator; clock: Clock }, input: SettingInput, existing?: Setting): Promise<Setting> {
  if (!input.name.trim()) throw new Error('名前を入れてください');
  const now = deps.clock.now().toISOString();
  const s: Setting = existing ? { ...existing, ...input, updatedAt: now } : { ...input, id: deps.ids.newId(), createdAt: now, updatedAt: now };
  await deps.repo.save(s);
  return s;
}

export async function savePlayingStyle(deps: { repo: PlayingStyleRepository; ids: IdGenerator; clock: Clock }, input: { name: string; memo: string }, existing?: PlayingStyle): Promise<PlayingStyle> {
  if (!input.name.trim()) throw new Error('名前を入れてください');
  const s: PlayingStyle = existing ? { ...existing, ...input } : { ...input, id: deps.ids.newId(), createdAt: deps.clock.now().toISOString() };
  await deps.repo.save(s);
  return s;
}
