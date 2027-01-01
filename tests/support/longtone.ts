import { expect, type Page } from '@playwright/test';

/** 画面を消さない要求を記録する（E-29） */
export async function recordWakeLock(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __wakeLog: string[] }).__wakeLog = log;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async (type: string) => {
          log.push(`request:${type}`);
          return Object.assign(new EventTarget(), { released: false, type, release: async () => { log.push('release'); } });
        },
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { __wakeLog: string[] }).__wakeLog);
}

/** 録音画面からロングトーン用の画面を開き、マイクをオンにする */
export async function openLongTone(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: '半音ずつ下げるロングトーン' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ロングトーン' })).toBeVisible();
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await expect(page.getByRole('button', { name: '始める' })).toBeEnabled();
}

export const resultRows = (page: Page) => page.getByRole('list', { name: '音ごとの結果' }).getByRole('listitem');

export async function finish(page: Page): Promise<void> {
  await page.getByRole('button', { name: '終わる' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ロングトーンの結果' })).toBeVisible({ timeout: 15_000 });
}
