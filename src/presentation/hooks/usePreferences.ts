import { useCallback, useEffect, useRef, useState } from 'react';
import type { Preferences, Theme } from '../../domain/model/preferences.ts';

export type PreferencesUseCases = {
  load(): Promise<Preferences>;
  update(current: Preferences, patch: Partial<Preferences>): Promise<Preferences>;
  /** 端末に保護を要求した結果（N-05） */
  requestPersistence(): Promise<boolean | null>;
  applyTheme(theme: Theme): void;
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

  const theme = prefs?.theme;
  useEffect(() => {
    if (theme) useCases.applyTheme(theme);
  }, [useCases, theme]);

  // 続けて変えても前の変更を消さないよう、最新の値に重ねて順に保存する
  const latest = useRef<Preferences | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    latest.current = prefs;
  }, [prefs]);

  const update = useCallback(
    (patch: Partial<Preferences>): Promise<void> => {
      const current = latest.current;
      if (!current) return Promise.resolve();
      const next = { ...current, ...patch };
      latest.current = next;
      setPrefs(next);
      const done = queue.current.then(() => useCases.update(current, patch)).then(() => undefined);
      queue.current = done.catch(() => {});
      return done;
    },
    [useCases],
  );

  return { prefs, persisted, update };
}
