import { expect, test } from '@playwright/test';
import { LAB_STYLES, seedLab } from '../support/labSeed.ts';
import { assignLab, openLab } from '../support/lab.ts';
import { savedPrefs } from '../support/app.ts';

/**
 * E-22：検証ラボでパラメータを変えて再計算、JSONをコピー・貼り付け（F-28、F-29）
 * 値が変わり正式な値との違いに印。JSONで同じ値に戻る。再読み込み後も残る
 */
test('E-22 パラメータを変えて再計算し、JSONで戻す', async ({ page }) => {
  test.setTimeout(120_000);
  await seedLab(page);
  await openLab(page);
  await assignLab(page, LAB_STYLES);

  const brightnessCell = () => page.locator('tr[data-metric="brightness"] td').nth(1).textContent();
  await page.getByRole('button', { name: '再計算' }).click();
  await expect(page.getByRole('table', { name: '判定表' })).toBeVisible({ timeout: 60_000 });
  const official = await brightnessCell();

  // 倍音の帯域を変えて再計算すると値が変わり、正式な値との違いに印が付く
  await page.getByText('パラメータ', { exact: true }).click();
  const bandwidth = page.getByLabel(/^倍音の帯域/);
  await bandwidth.fill('0.05');
  await expect(page.getByText('正式：0.2')).toBeVisible();
  await expect(page.getByText(/正式な値と違う項目 1/)).toBeVisible();
  await page.getByRole('button', { name: '再計算' }).click();
  await expect(page.getByRole('button', { name: '再計算' })).toBeVisible({ timeout: 60_000 });
  await expect.poll(brightnessCell).not.toBe(official);
  const trial = await brightnessCell();

  // JSONをコピー → 正式な値に戻す → 貼り付けで同じ値に戻る
  await page.getByRole('button', { name: 'JSONをコピー' }).click();
  const json = await page.getByLabel(/コピーしたJSON/).inputValue();
  expect(JSON.parse(json).analysis.harmonicBandwidth).toBe(0.05);
  await page.getByRole('button', { name: '正式な値に戻す' }).click();
  await expect(bandwidth).toHaveValue('0.2');
  await expect(page.getByText('正式：0.2')).toHaveCount(0);

  await page.getByRole('button', { name: 'JSONを貼り付け' }).click();
  await page.getByLabel('貼り付けるJSON').fill('{"analysis":{"harmonicBandwidth":9}}');
  await page.getByRole('button', { name: 'この値にする' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('貼り付けるJSON').fill(json);
  await page.getByRole('button', { name: 'この値にする' }).click();
  await expect(bandwidth).toHaveValue('0.05');

  // 再読み込み後も残る（割り当てとパラメータ）。保存が終わってから読み込み直す
  await expect.poll(async () => ((await savedPrefs(page))?.labParams as { analysis: { harmonicBandwidth: number } } | null)?.analysis.harmonicBandwidth).toBe(0.05);
  await page.reload();
  await openLab(page);
  await expect(page.getByLabel('条件B')).toHaveValue('style-b');
  await page.getByText(/^パラメータ/).click();
  await expect(page.getByLabel(/^倍音の帯域/)).toHaveValue('0.05');
  await page.getByRole('button', { name: '再計算' }).click();
  await expect.poll(brightnessCell, { timeout: 60_000 }).toBe(trial);
});
