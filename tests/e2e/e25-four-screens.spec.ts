import { expect, test } from '@playwright/test';
import { openAndTurnOnMic, openTab } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * E-25：チューナー・メトロノーム・録音・分析の4画面（F-33、03-screens.md）
 * 切り替えられ、収録中は他の画面を開けない。録音が終わると分析に結果が出て、次の録音に進める
 */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes.wav', { loop: false }) });

test('E-25 4画面を切り替え、録音の結果を分析で見る', async ({ page }) => {
  test.setTimeout(60_000);
  await openAndTurnOnMic(page);
  const nav = page.getByRole('navigation', { name: '画面の切り替え' });
  await expect(nav.getByRole('button')).toHaveText(['チューナー', 'メトロノーム', '録音', '分析']);
  const heading = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  for (const name of ['チューナー', 'メトロノーム', '分析', '録音'] as const) {
    await openTab(page, name);
    await expect(heading(name)).toBeVisible();
  }
  // マイクは一度オンにすれば、チューナーでもそのまま使える
  await openTab(page, 'チューナー');
  await expect(page.getByRole('status', { name: 'チューナーの表示' })).toBeVisible();
  await openTab(page, '録音');

  // 収録中は他の画面を開けない
  await page.getByRole('button', { name: '録音を始める' }).click();
  for (const name of ['チューナー', 'メトロノーム', '分析']) await expect(nav.getByRole('button', { name })).toBeDisabled();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '停止' }).click();

  // 結果は分析に出る。他の画面を見て戻っても、保存していない結果が残っている
  await expect(heading('結果')).toBeVisible();
  await expect(nav.getByRole('button', { name: '分析' })).toHaveAttribute('aria-current', 'page');
  await openTab(page, '録音');
  await expect(page.getByText('まだ保存していません。')).toBeVisible();
  await expect(page.getByRole('button', { name: '次の録音をする' })).toHaveCount(0);
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('保存しました。分析の一覧から開けます。')).toBeVisible();

  // 結果を閉じると一覧に出る
  await page.getByRole('button', { name: '戻る', exact: true }).click();
  await expect(page.getByRole('list', { name: '保存した録音' }).getByRole('listitem')).toHaveCount(1);
  await openTab(page, '録音');
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
  // 4つのボタンが横にはみ出さない
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
