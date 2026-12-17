import { expect, test } from '@playwright/test';
import { openAndTurnOnMic } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/** E-06：指定と違う音（実音B3、+100セント）の音源で、吹き間違いの警告が出る（F-05） */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes-wrong.wav', { loop: false }) });

test('E-06 吹き間違いの警告', async ({ page }) => {
  test.setTimeout(90_000);
  await openAndTurnOnMic(page);
  // 起動直後の疑似マイクは音が乱れる（約10ミリ秒の重複）ことがあるため、少し待ってから始める。
  // 先頭の無音2秒の中で始めるので、録音開始直前1秒の背景音も取れる（実際の使い方と同じ）
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '録音を始める' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '結果' })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole('alert').filter({ hasText: '1回目・2回目・3回目は、指定した音と違う高さのようです（吹き間違い）' })).toBeVisible({ timeout: 15_000 });
});
