import { expect, test } from '@playwright/test';
import { openAndTurnOnMic } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/** E-17：高さを揺らした音源で、ずれと揺れが既知の値の許容範囲（ずれ ±3、揺れ 14.1±2 セント）（F-23） */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes-vibrato.wav', { loop: false }) });

const centsIn = (text: string | null) => {
  const m = (text ?? '').match(/([+−±]?)(\d+\.\d) セント/);
  if (!m) throw new Error(`読めません：${text}`);
  return (m[1] === '−' ? -1 : 1) * Number(m[2]);
};

test('E-17 高さを揺らした音源', async ({ page }) => {
  test.setTimeout(60_000);
  await openAndTurnOnMic(page);
  await page.getByRole('button', { name: '録音を始める' }).click();
  await page.waitForTimeout(9000); // 無音2秒＋1回目5秒＋間1.5秒、2回目の途中まで
  await page.getByRole('button', { name: '停止' }).click();

  await expect(page.getByRole('heading', { level: 1, name: '結果' })).toBeVisible();
  const offset = page.getByLabel('ずれ（平均）');
  await expect(offset).toBeVisible({ timeout: 10_000 });
  expect(Math.abs(centsIn(await offset.textContent()))).toBeLessThanOrEqual(3);
  expect(Math.abs(centsIn(await page.getByLabel('ピッチの揺れ').textContent()) - 14.1)).toBeLessThanOrEqual(2);
  await expect(page.getByRole('img', { name: '高さの軌跡のグラフ' })).toBeVisible();
});
