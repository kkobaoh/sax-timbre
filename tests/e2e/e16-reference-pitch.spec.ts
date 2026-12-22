import { expect, test } from '@playwright/test';
import { openTab, openTuner, savedPrefs } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { readTunerCents } from '../support/tuner.ts';

/** E-16：基準ピッチ440と442で表示が約8セント変わり、再読み込み後も設定が残る（F-22） */
test.use({ launchOptions: fakeMicLaunchOptions('sharp20.wav') });

test('E-16 基準ピッチ440と442', async ({ page }) => {
  await openTuner(page);
  const at442 = await readTunerCents(page);

  await page.getByRole('button', { name: '設定' }).click();
  const sheet = page.getByRole('dialog', { name: '設定' });
  await sheet.getByLabel('基準ピッチ（A4）').selectOption('440');
  await sheet.getByRole('button', { name: '閉じる' }).click();
  await expect(page.getByText('基準 A=440 Hz')).toBeVisible();
  const at440 = await readTunerCents(page);
  expect(Math.abs(at440 - at442 - 7.85)).toBeLessThanOrEqual(2);

  await expect.poll(async () => (await savedPrefs(page))?.referencePitchHz).toBe(440);
  await page.reload();
  await openTab(page, 'チューナー');
  await page.getByRole('button', { name: '設定' }).click();
  await expect(page.getByRole('dialog', { name: '設定' }).getByLabel('基準ピッチ（A4）')).toHaveValue('440');
  await page.getByRole('dialog', { name: '設定' }).getByRole('button', { name: '閉じる' }).click();
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  expect(Math.abs((await readTunerCents(page)) - at440)).toBeLessThanOrEqual(2);
});
