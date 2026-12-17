import { useCallback, useEffect, useState } from 'react';
import type { SettingInput } from '../../application/usecases/library.ts';
import type { PlayingStyle, Setting } from '../../domain/model/recording.ts';

export type LibraryUseCases = {
  listSettings(): Promise<Setting[]>;
  saveSetting(input: SettingInput, existing?: Setting): Promise<Setting>;
  listStyles(): Promise<PlayingStyle[]>;
  saveStyle(input: { name: string; memo: string }, existing?: PlayingStyle): Promise<PlayingStyle>;
};

export function useLibrary(useCases: LibraryUseCases) {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [styles, setStyles] = useState<PlayingStyle[]>([]);

  const refresh = useCallback(async () => {
    const [s, p] = await Promise.all([useCases.listSettings(), useCases.listStyles()]);
    setSettings(s);
    setStyles(p);
  }, [useCases]);

  useEffect(() => {
    // 初回の読み込み（外部の保存場所との同期）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const saveSetting = useCallback(async (input: SettingInput, existing?: Setting) => {
    const s = await useCases.saveSetting(input, existing);
    await refresh();
    return s;
  }, [refresh, useCases]);

  const saveStyle = useCallback(async (input: { name: string; memo: string }, existing?: PlayingStyle) => {
    const s = await useCases.saveStyle(input, existing);
    await refresh();
    return s;
  }, [refresh, useCases]);

  const settingName = (id: string | null) => (id ? settings.find((s) => s.id === id)?.name ?? '（削除済み）' : 'セッティング指定なし');
  const styleName = (id: string | null) => (id ? styles.find((s) => s.id === id)?.name ?? '（削除済み）' : '吹き方指定なし');

  return { settings, styles, saveSetting, saveStyle, refresh, settingName, styleName };
}
