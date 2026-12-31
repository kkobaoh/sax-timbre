import { expect, test } from '@playwright/test';
import { openTab, savedPrefs } from '../support/app.ts';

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

  for (const tab of ['録音', 'チューナー'] as const) {
    await openTab(page, tab);
    await page.getByRole('button', { name: '使い方' }).click();
    const sheet = page.getByRole('dialog', { name: '使い方' });
    await expect(sheet).toContainText('余裕あり');
    await sheet.getByRole('button', { name: '閉じる' }).click();
    await expect(sheet).toHaveCount(0);
  }

  // 準備中の音は選べず、使う人向けの言葉で説明する
  await openTab(page, '録音');
  await page.getByRole('button', { name: /真ん中のソ/ }).click();
  const notes = page.getByRole('dialog', { name: '音の選択' });
  await expect(notes).toContainText('今使えるのは真ん中のソだけです');
  await expect(notes).not.toContainText('MVP');
  for (const n of [/低いレ/, /高いラ/]) await expect(notes.getByRole('button', { name: n })).toBeDisabled();
  await notes.getByRole('button', { name: '閉じる' }).click();

  await openTab(page, '分析');
  await expect(page.getByText('ブラウザのデータを消すと、録音も消えます')).toBeVisible();
});
