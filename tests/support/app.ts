import { expect, type Locator, type Page } from '@playwright/test';

/** 練習画面を開き、マイクをオンにして待機状態にする */
export async function openAndTurnOnMic(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
}

export type Tab = '練習' | '分析';

/** 画面下のボタンで切り替える */
export async function openTab(page: Page, name: Tab): Promise<void> {
  await page.getByRole('navigation', { name: '画面の切り替え' }).getByRole('button', { name, exact: true }).click();
}

/** 練習画面の上のシートを開く */
export async function openSheet(page: Page, button: string | RegExp, title: string): Promise<Locator> {
  await page.getByRole('main').or(page.getByRole('banner')).getByRole('button', { name: button }).click();
  const sheet = page.getByRole('dialog', { name: title, exact: true });
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function closeSheet(sheet: Locator): Promise<void> {
  await sheet.getByRole('button', { name: '閉じる' }).click();
  await expect(sheet).toHaveCount(0);
}

/** 録音の後の短い結果から、分析の詳しい結果を開く */
export async function openDetail(page: Page, timeout = 10_000): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: '録音の結果' })).toBeVisible({ timeout });
  await page.getByRole('button', { name: '詳しく見る' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '結果', exact: true })).toBeVisible();
}

/** 結果画面の中身を切り替える */
export async function openResultView(page: Page, name: '高さ' | '音色' | '音量' | '情報'): Promise<void> {
  await page.getByRole('group', { name: '見る内容' }).getByRole('button', { name }).click();
}

/** 縦のはみ出し（px） */
export const overflowY = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

/** 結果画面の「録音の情報」の値 */
export async function resultValue(page: Page, label: string): Promise<string> {
  await openResultView(page, '情報');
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
