import { expect, test } from '@playwright/test';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { allowMicrophoneAgain, denyMicrophone } from '../support/micStubs.ts';

/** E-03：マイクを拒否すると対処方法が表示され、再試行と履歴が操作できる（F-01） */
test.use({ launchOptions: fakeMicLaunchOptions('tone-10s.wav') });

test('E-03 マイクを拒否する', async ({ page }) => {
  await denyMicrophone(page);
  await page.goto('/');

  await page.getByRole('button', { name: 'マイクをオンにする' }).click();

  const denied = page.getByRole('region', { name: 'マイクが使えません' });
  await expect(denied).toBeVisible();
  await expect(denied).toContainText('「権限」→「マイク」');
  await expect(page.getByRole('button', { name: '録音を始める' })).toHaveCount(0);

  // 履歴はマイクなしで開ける
  await denied.getByRole('button', { name: '履歴を開く' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '履歴' })).toBeVisible();

  // 録音画面に戻ると、拒否の状態のまま
  await page.getByRole('navigation', { name: '画面の切り替え' }).getByRole('button', { name: '録音' }).click();
  await expect(denied).toBeVisible();

  // 許可してから再試行すると、マイクがオンになる
  await allowMicrophoneAgain(page);
  await denied.getByRole('button', { name: 'もう一度試す' }).click();
  await expect(denied).toHaveCount(0);
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
});
