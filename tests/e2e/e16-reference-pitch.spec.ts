import { expect, test } from '@playwright/test';
import { closeSheet, openAndTurnOnMic, openSheet, savedPrefs } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { readTunerCents } from '../support/tuner.ts';

/** E-16：基準ピッチ440と442で表示が約8セント変わり、再読み込み後も設定が残る（F-22） */
test.use({ launchOptions: fakeMicLaunchOptions('sharp20.wav') });

test('E-16 基準ピッチ440と442', async ({ page }) => {
  await openAndTurnOnMic(page);
  const at442 = await readTunerCents(page);

  const sheet = await openSheet(page, '設定', '設定');
  await sheet.getByLabel('基準の高さ（A4）').selectOption('440');
  await expect(sheet.getByText('基準 A=440 Hz')).toBeVisible();
  await expect(sheet.getByRole('img', { name: '直近5秒の高さ' })).toBeVisible();
  await closeSheet(sheet);
  const at440 = await readTunerCents(page);
  expect(Math.abs(at440 - at442 - 7.85)).toBeLessThanOrEqual(2);

  await expect.poll(async () => (await savedPrefs(page))?.referencePitchHz).toBe(440);
  await page.reload();
  await page.getByRole('button', { name: '設定' }).click();
  await expect(page.getByRole('dialog', { name: '設定' }).getByLabel('基準の高さ（A4）')).toHaveValue('440');
  await page.getByRole('dialog', { name: '設定' }).getByRole('button', { name: '閉じる' }).click();
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  expect(Math.abs((await readTunerCents(page)) - at440)).toBeLessThanOrEqual(2);
});
