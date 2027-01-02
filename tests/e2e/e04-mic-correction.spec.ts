import { expect, test } from '@playwright/test';
import { closeSheet, openAndTurnOnMic, openDetail, openSheet, resultValue } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { overrideMicSettings } from '../support/micStubs.ts';

/** E-04：自動補正がオフにならない状態では、該当項目が「オン」と表示され警告が出る（F-03） */
test.use({ launchOptions: fakeMicLaunchOptions('tone-10s.wav') });

const WARNING = 'マイクの自動補正がオフになっていません（自動ゲイン：オン）。結果の比較に影響することがあります';

test('E-04 自動補正がオフにならない状態', async ({ page }) => {
  await overrideMicSettings(page, { autoGainControl: true });
  await openAndTurnOnMic(page);

  // シートを開かなくても警告が見える
  await expect(page.getByRole('region', { name: '録音' }).getByRole('alert')).toHaveText(WARNING);
  const sheet = await openSheet(page, /^音量とマイク/, '音量とマイク');
  const status = page.getByRole('region', { name: 'マイク補正' });
  await expect(status.getByRole('listitem').filter({ hasText: '自動ゲイン' })).toContainText('オン');
  await expect(status.getByRole('listitem').filter({ hasText: 'エコー除去' })).toContainText('オフ');
  await expect(status.getByRole('alert')).toHaveText(WARNING);
  await closeSheet(sheet);

  // 結果にも実際の値が残る
  await page.getByRole('button', { name: '録音を始める' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '停止' }).click();
  await openDetail(page);
  expect(await resultValue(page, '自動ゲイン')).toBe('オン');
  await expect(page.getByRole('alert').filter({ hasText: WARNING })).toBeVisible();
});

test('E-04 補正がすべてオフなら警告は出ない', async ({ page }) => {
  await openAndTurnOnMic(page);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await openSheet(page, /^音量とマイク/, '音量とマイク');
  const status = page.getByRole('region', { name: 'マイク補正' });
  await expect(status.getByRole('listitem')).toHaveText(['エコー除去 オフ', 'ノイズ抑制 オフ', '自動ゲイン オフ']);
  await expect(status.getByRole('alert')).toHaveCount(0);
});
