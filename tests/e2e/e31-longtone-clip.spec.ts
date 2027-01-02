import { expect, test } from '@playwright/test';
import { closeSheet, openSheet } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { finish, openLongTone, resultRows } from '../support/longtone.ts';

/**
 * E-31：Wake Lock のないブラウザでも練習でき、割れた音に印が付く（F-38、F-40）
 * longtone-clip.wav：58（割れる）、57（割れない）
 */
test.use({ launchOptions: fakeMicLaunchOptions('longtone-clip.wav', { loop: false }) });

test('E-31 画面を消さない機能がなくても動き、割れた音だけに印が付く', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'wakeLock', { value: undefined, configurable: true }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openLongTone(page);
  const sheet = await openSheet(page, '拍子・音量', '拍子・音量');
  await sheet.getByRole('switch', { name: '録音中も音を鳴らす' }).check();
  await closeSheet(sheet);
  await page.getByRole('button', { name: 'ロングトーンを始める' }).click();
  const main = page.getByRole('main', { name: '録音中' });
  await expect(main).toContainText('音割れしています', { timeout: 10_000 });
  await expect(main).toContainText('2音目を録音中', { timeout: 10_000 });
  await expect(main).toContainText('音割れがありました');
  await expect(main).toContainText('次の音を待っています', { timeout: 5000 });
  await finish(page);
  await expect(resultRows(page)).toHaveCount(2);
  await expect(resultRows(page).nth(0)).toContainText('音割れ');
  await expect(resultRows(page).nth(1)).not.toContainText('音割れ');
  await expect(resultRows(page).nth(0).getByLabel('高さのずれ')).toHaveText(/^— → [±+−]\d+$/);
  await expect(resultRows(page).nth(0).getByLabel('揺れ')).toHaveText(/^— → \d+\.\d$/);
  expect(errors).toEqual([]);
});
