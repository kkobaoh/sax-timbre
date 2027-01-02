import { expect, test } from '@playwright/test';

test.describe('M0：アプリの土台', () => {
  test('練習画面が開き、エラーが出ない', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: '練習' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: '画面の切り替え' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('ホーム画面に追加できるよう manifest とアイコンがある', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const res = await request.get(href!);
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect([manifest.name, manifest.short_name, await page.title()]).toEqual(['Sax Timbre', 'Sax Timbre', 'Sax Timbre']);
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const icon of manifest.icons) {
      expect((await request.get(icon.src)).ok()).toBe(true);
    }
  });

  test('外部へ通信しないよう CSP が付いている', async ({ request }) => {
    const res = await request.get('/');
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(res.headers()['permissions-policy']).toContain('microphone=(self)');
  });
});
