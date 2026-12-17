import { expect, type Page } from '@playwright/test';

/** 録音画面を開き、マイクをオンにして待機状態にする */
export async function openAndTurnOnMic(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
}

/** 結果画面の「録音の情報」の値 */
export async function resultValue(page: Page, label: string): Promise<string> {
  const row = page.getByRole('row', { name: new RegExp(`^${label}`) });
  return (await row.getByRole('cell').textContent())?.trim() ?? '';
}

/** IndexedDB に保存済みの設定（再読み込みの前に、保存が終わったのを確かめるため） */
export async function savedPrefs(page: Page): Promise<Record<string, unknown> | null> {
  return page.evaluate(
    () =>
      new Promise<Record<string, unknown> | null>((res, rej) => {
        const req = indexedDB.open('sax-timbre');
        req.onerror = () => rej(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const get = db.transaction('prefs').objectStore('prefs').get('prefs');
          get.onsuccess = () => {
            db.close();
            res((get.result as Record<string, unknown>) ?? null);
          };
          get.onerror = () => rej(get.error);
        };
      }),
  );
}
