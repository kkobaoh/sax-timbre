import { expect, type Page } from '@playwright/test';

export async function openLab(page: Page): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: '履歴' }).click();
  await page.getByRole('button', { name: '検証ラボ' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '検証ラボ' })).toBeVisible();
}

export async function assignLab(page: Page, styles: readonly { name: string }[]): Promise<void> {
  await page.getByLabel('条件A').selectOption({ label: styles[0]!.name });
  await page.getByLabel('条件B').selectOption({ label: styles[1]!.name });
  await page.getByLabel('対照（A 休憩後）').selectOption({ label: styles[2]!.name });
}

/** 判定表の1行：判定（adopted／rejected／insufficient）と理由 */
export async function verdictOf(page: Page, metric: string): Promise<{ verdict: string | null; reasons: string }> {
  const row = page.locator(`tr[data-metric="${metric}"]`);
  const verdict = await row.locator('[data-verdict]').getAttribute('data-verdict');
  const r = row.locator('[data-reasons]');
  const reasons = (await r.count()) ? ((await r.textContent()) ?? '') : '';
  return { verdict, reasons: reasons.trim() };
}
