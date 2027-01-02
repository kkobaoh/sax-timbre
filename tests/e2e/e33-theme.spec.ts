import { expect, test, type Page } from '@playwright/test';
import { closeSheet, openSheet, savedPrefs } from '../support/app.ts';

/** E-33：端末と逆のテーマを選ぶ、開き直す、端末に合わせるに戻す（F-44、03 §3.1.1） */
const LIGHT = { ground: 'rgb(253, 231, 195)', scheme: 'light', bar: '#9a5b00' };
const DARK = { ground: 'rgb(31, 26, 20)', scheme: 'dark', bar: '#1f1a14' };
const look = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const bar = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((m) => matchMedia(m.media || 'all').matches);
    return { ground: s.backgroundColor, scheme: s.colorScheme, bar: bar.map((m) => m.content).join() };
  });
const choose = async (page: Page, name: string) => {
  const sheet = await openSheet(page, '設定', '設定');
  await sheet.getByRole('button', { name, exact: true }).click();
  await expect(sheet.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  return sheet;
};

for (const [device, own, other, label] of [['light', LIGHT, DARK, 'ダーク'], ['dark', DARK, LIGHT, 'ライト']] as const) {
  test.describe(`端末が ${device}`, () => {
    test.use({ colorScheme: device });
    test(`E-33 ${label}を選び、開き直し、端末に合わせるに戻す`, async ({ page }) => {
      await page.goto('/');
      expect(await look(page)).toEqual(own);
      const sheet = await choose(page, label);
      expect(await look(page)).toEqual(other);
      await closeSheet(sheet);
      await expect.poll(async () => (await savedPrefs(page))?.theme).toBe(label === 'ダーク' ? 'dark' : 'light');

      // 開き直すと、アプリの JS が動く前（設定を読む前）から選んだ色
      await page.route('**/assets/*.js', (r) => r.abort());
      await page.reload();
      expect(await look(page)).toEqual(other);
      await page.unroute('**/assets/*.js');
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: '練習' })).toBeVisible();
      expect(await look(page)).toEqual(other);

      // 戻すと端末の色になり、端末が切り替わればすぐ追いつく
      await choose(page, '端末に合わせる');
      expect(await look(page)).toEqual(own);
      await page.emulateMedia({ colorScheme: device === 'light' ? 'dark' : 'light' });
      await expect.poll(() => look(page)).toEqual(other);
    });
  });
}
