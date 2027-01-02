import { expect, type Page } from '@playwright/test';

/** チューナーに表示されているセント値（安定するまで待ってから読む） */
export async function readTunerCents(page: Page): Promise<number> {
  const display = page.getByRole('status', { name: 'チューナーの表示' });
  await expect(display).toContainText(/\dセント/, { timeout: 8000 });
  // 中央値が5回分たまるまで少し待つ
  await page.waitForTimeout(800);
  const text = (await display.textContent()) ?? '';
  const m = text.match(/([+−±])(\d+)セント/);
  if (!m) throw new Error(`セント値が読めません：${text}`);
  return (m[1] === '−' ? -1 : 1) * Number(m[2]);
}
