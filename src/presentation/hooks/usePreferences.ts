import { useCallback, useEffect, useState } from 'react';
import type { Preferences } from '../../domain/model/preferences.ts';

export type PreferencesUseCases = {
  load(): Promise<Preferences>;
  update(current: Preferences, patch: Partial<Preferences>): Promise<Preferences>;
  /** 端末に保護を要求した結果（N-05） */
  requestPersistence(): Promise<boolean | null>;
};

export function usePreferences(useCases: PreferencesUseCases) {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void useCases.load().then((p) => alive && setPrefs(p));
    void useCases.requestPersistence().then((r) => alive && setPersisted(r)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [useCases]);

  const update = useCallback(
    async (patch: Partial<Preferences>) => {
      if (!prefs) return;
      setPrefs({ ...prefs, ...patch });
      setPrefs(await useCases.update(prefs, patch));
    },
    [prefs, useCases],
  );

  return { prefs, persisted, update };
}
