import type { Preferences } from '../../domain/model/preferences.ts';

export interface PreferencesStore {
  load(): Promise<Preferences>;
  save(prefs: Preferences): Promise<void>;
}
