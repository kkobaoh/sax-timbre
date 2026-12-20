import { expect, test } from '@playwright/test';
import { openAndTurnOnMic, resultValue } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/** E-02：音割れした音源を録音すると、音割れの警告が出る（F-02） */
test.use({ launchOptions: fakeMicLaunchOptions('clip.wav') });

test('E-02 音割れした音源を録音する', async ({ page }) => {
  await openAndTurnOnMic(page);
  await expect(page.getByRole('status').filter({ hasText: '音割れなし' })).toBeVisible();
  // 吹く前は試し吹きの判定をしない
  await expect(page.getByLabel('試し吹きの判定')).toHaveAttribute('data-verdict', 'silent');

  // 先頭の無音2秒の後、飽和した音が届くと警告が出る
  const warning = page.getByRole('status').filter({ hasText: '音割れしています。少し離すか弱く吹いて録り直してください' });
  await expect(warning).toBeVisible({ timeout: 6000 });
  await expect(page.getByLabel('試し吹きの判定')).toHaveAttribute('data-verdict', 'clipped');
  await expect(page.getByLabel('試し吹きの判定')).toContainText('上限まで 0.0 dB');

  await page.getByRole('button', { name: '録音を始める' }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: '停止' }).click();

  await expect(page.getByRole('heading', { level: 1, name: '結果' })).toBeVisible();
  expect(await resultValue(page, '音割れ')).toBe('あり');
  expect(await resultValue(page, 'いちばん大きい音')).toContain('割れ');
  await expect(page.getByRole('alert').filter({ hasText: '音割れがありました' })).toBeVisible();
});
