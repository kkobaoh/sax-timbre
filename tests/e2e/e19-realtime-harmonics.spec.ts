import { expect, test } from '@playwright/test';
import { openAndTurnOnMic, openSheet, savedPrefs } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/** E-19：既知の倍音比の音源で各棒が ±2 dB、無音で棒が消える（F-25） */
test.use({ launchOptions: fakeMicLaunchOptions('harmonics-known.wav') });

const KNOWN = [0, -3, -8, -12, -6, -20, -25, -15, -30, -35, -38, -40, -45, -50, -55];
const total = KNOWN.reduce((a, d) => a + 10 ** (d / 10), 0);
const EXPECTED = KNOWN.map((d) => Math.max(-60, d - 10 * Math.log10(total)));

test('E-19 既知の倍音比の音源', async ({ page }) => {
  await openAndTurnOnMic(page);
  await openSheet(page, '設定', '設定');
  const bars = page.getByRole('list', { name: '倍音の大きさ' }).getByRole('listitem');
  await expect(bars).toHaveCount(15, { timeout: 8000 });
  await page.waitForTimeout(1000); // 平滑化の3フレームがそろうまで
  const values = await bars.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-db'))));
  EXPECTED.forEach((e, i) => expect(Math.abs(values[i]! - e), `第${i + 1}倍音`).toBeLessThanOrEqual(2));

  // 棒の下端がそろっている（番号のある列だけずれない）
  const bottoms = await bars.evaluateAll((els) => els.map((e) => e.firstElementChild!.getBoundingClientRect().bottom));
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(0.5);

  // 音（5秒）が終わり無音になると棒が消える
  await expect(bars).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByRole('region', { name: '倍音（リアルタイム）' })).toContainText('音を吹くと表示されます');

  // 隠すと表示されず、再読み込み後も隠したまま
  await page.getByRole('switch', { name: '隠す' }).check();
  await expect(page.getByRole('list', { name: '倍音の大きさ' })).toHaveCount(0);
  await expect.poll(async () => (await savedPrefs(page))?.showRealtimeHarmonics).toBe(false);
  await page.reload();
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await openSheet(page, '設定', '設定');
  await expect(page.getByRole('switch', { name: '隠す' })).toBeChecked();
});
