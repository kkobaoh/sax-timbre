import { expect, test } from '@playwright/test';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { finish, openLongTone, recordWakeLock, resultRows } from '../support/longtone.ts';

/**
 * E-29：半音ずつ下げるロングトーンを、終わるまで触らずに録る（F-38、F-39、15-longtone.md）
 * longtone.wav：ひと息で 58・57・56、その後に 55・54・53 を1音ずつ（実音のMIDI番号）
 */
test.use({ launchOptions: fakeMicLaunchOptions('longtone.wav', { loop: false }) });

test('E-29 始めてから終わるまで触らずに、6音を録る', async ({ page }) => {
  test.setTimeout(60_000);
  const wakeLog = await recordWakeLock(page);
  await openLongTone(page);
  await expect(page.getByLabel('始めの音')).toHaveValue('58');
  await expect(page.getByLabel('始めの音').locator('option:checked')).toHaveText('真ん中のソ（G4）');
  await page.getByRole('button', { name: '始める' }).click();

  const main = page.getByRole('main', { name: '練習中' });
  await expect(main).toContainText('次の音を待っています');
  await expect(main).toContainText('60 BPM');
  await expect(main.getByRole('list', { name: '拍' }).locator('li[aria-current="step"]')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: '画面の切り替え' })).toHaveCount(0);
  await expect(main).toContainText('1音目を録音中');
  await expect(main.getByLabel('音名')).toHaveText('ソ');
  await expect(main.getByLabel('判定')).toHaveText('合っています');
  await expect(main).toContainText('音割れなし');
  // 離れて読める大きさで、縦にはみ出さない
  const size = await main.getByLabel('音名').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(size).toBeGreaterThanOrEqual(100);
  expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);

  await expect(main).toContainText('3音目を録音中', { timeout: 10_000 });
  await expect(main.getByLabel('音名')).toHaveText('ファ');
  // 3テイクを超えても続く
  await expect(main).toContainText('6音目を録音中', { timeout: 15_000 });
  expect(await wakeLog()).toEqual(['request:screen']);
  await expect(main).toContainText('次の音を待っています', { timeout: 5000 });
  await finish(page);

  await expect(resultRows(page)).toHaveCount(6);
  await expect(resultRows(page).locator('strong')).toHaveText(['ソ', 'ファ♯', 'ファ', 'ミ', 'ミ♭', 'レ']);
  expect(await wakeLog()).toEqual(['request:screen', 'release']);
  await page.getByRole('button', { name: '閉じる' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '録音' })).toBeVisible();
  await expect(page.getByRole('region', { name: '鳴っているメトロノーム' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
});
