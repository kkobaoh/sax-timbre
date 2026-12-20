import { expect, test } from '@playwright/test';
import { LAB_STYLES, seedLab } from '../support/labSeed.ts';
import { assignLab, openLab, verdictOf } from '../support/lab.ts';

/**
 * E-21：2日分・3条件のテイクをシードし、検証ラボで割り当てる（F-27）
 * 倍音比だけ変えた条件で明るさが「採用」、差のない指標（ピッチの揺れ）が「不採用」と理由つきで出る
 */
test('E-21 検証ラボの採用判定', async ({ page }) => {
  await seedLab(page);
  await openLab(page);
  await assignLab(page, LAB_STYLES);

  // 条件ごと・日ごとのテイク数（2録音×3テイク）
  const counts = page.getByRole('table', { name: 'テイク数' });
  await expect(counts.getByRole('row', { name: /^A 6 6$/ })).toBeVisible();
  await expect(counts.getByRole('row', { name: /^B 6 6$/ })).toBeVisible();

  await page.getByRole('button', { name: '再計算' }).click();
  await expect(page.getByRole('table', { name: '判定表' })).toBeVisible({ timeout: 60_000 });

  expect(await verdictOf(page, 'brightness')).toEqual({ verdict: 'adopted', reasons: '' });
  const pitch = await verdictOf(page, 'pitchSdCents');
  expect(pitch.verdict).toBe('rejected');
  expect(pitch.reasons).not.toBe('');

  // 上限まで余裕の少ないテイク（シードの1件目・3回目だけ）に印が付く
  await expect(page.locator('[data-headroom="tight"]')).toContainText('1件あります（割れ 0件、ぎりぎり 1件）');
  await expect(page.locator('[data-tight="true"]')).toHaveCount(1);
  await page.locator('[data-tight="true"]').click();
  await expect(page.getByText(/いちばん大きい音：−2\.\d dBFS（上限まで 2\.\d dB、ぎりぎり）/)).toBeVisible();

  // テイクの値の図から1テイクを選んで確認できる
  await page.getByRole('button', { name: /^B・2026-12-01・1回目/ }).first().click();
  await expect(page.getByRole('heading', { name: /テイクの確認：2026-12-01・B・1回目/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'このテイクを再生' })).toBeVisible();
});
