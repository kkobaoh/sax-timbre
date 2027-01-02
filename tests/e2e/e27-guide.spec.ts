import { expect, test } from '@playwright/test';
import { closeSheet, openSheet, openTab, savedPrefs } from '../support/app.ts';

/** E-27：初めての人への使い方の案内と、録音が消える場合の注意書き（F-35、F-37） */
test('E-27 使い方の案内を閉じ、後からも読む', async ({ page }) => {
  await page.goto('/');
  const guide = page.getByRole('region', { name: 'はじめての方へ' });
  await expect(guide).toBeVisible();
  for (const t of ['アルトサックス', 'Android版のChrome', 'iPhone', 'この端末の中だけ', '余裕あり']) await expect(guide).toContainText(t);
  // 画面はふさがない
  await expect(page.getByRole('button', { name: 'マイクをオンにする' })).toBeEnabled();

  await guide.getByRole('button', { name: '案内を閉じる' }).click();
  await expect(guide).toHaveCount(0);
  await expect.poll(async () => (await savedPrefs(page))?.guideSeen).toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'マイクをオンにする' })).toBeVisible();
  await expect(guide).toHaveCount(0);

  const sheet = await openSheet(page, '使い方', '使い方');
  await expect(sheet).toContainText('余裕あり');
  await closeSheet(sheet);

  // 準備中の音は選べない
  const notes = page.getByLabel('音', { exact: true });
  await expect(notes.locator('option:checked')).toHaveText('G4（真ん中のソ）');
  for (const n of ['D4（低いレ） 準備中', 'A5（高いラ） 準備中']) await expect(notes.locator('option', { hasText: n })).toBeDisabled();

  await openTab(page, '分析');
  await expect(page.getByText('ブラウザのデータを消すと、録音も消えます')).toBeVisible();
});
