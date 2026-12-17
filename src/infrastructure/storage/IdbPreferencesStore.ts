import type { PreferencesStore } from '../../application/ports/PreferencesStore.ts';
import { withDefaults, type Preferences } from '../../domain/model/preferences.ts';
import { openSaxDb } from './db.ts';

const KEY = 'prefs';

export class IdbPreferencesStore implements PreferencesStore {
  async load(): Promise<Preferences> {
    const db = await openSaxDb();
    return withDefaults(await db.get('prefs', KEY));
  }

  async save(prefs: Preferences): Promise<void> {
    const db = await openSaxDb();
    await db.put('prefs', prefs, KEY);
  }
}
