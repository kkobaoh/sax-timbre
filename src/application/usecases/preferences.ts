import { isValidReferencePitch, type Preferences } from '../../domain/model/preferences.ts';
import type { PreferencesStore } from '../ports/PreferencesStore.ts';

/** 設定を変えて保存する。基準ピッチが範囲外なら保存しない */
export async function updatePreferences(store: PreferencesStore, current: Preferences, patch: Partial<Preferences>): Promise<Preferences> {
  const next = { ...current, ...patch };
  if (!isValidReferencePitch(next.referencePitchHz)) throw new Error('基準ピッチは438〜445 Hzです');
  await store.save(next);
  return next;
}
