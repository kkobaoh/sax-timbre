import { expect, test, type Page } from '@playwright/test';
import { openTab, savedPrefs } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * E-24：メトロノーム（F-32、14-metronome.md）
 * 拍が数えられテンポどおりに進む。タップでテンポが変わる。収録中は音が止まり拍の表示は続く。再読み込み後も設定が残る
 */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes.wav', { loop: false }) });

const panel = (page: Page) => page.getByRole('region', { name: 'メトロノーム', exact: true });
const count = async (page: Page) => Number(await panel(page).getAttribute('data-count'));
const tempo = async (page: Page) => Number(await panel(page).getByLabel('テンポ', { exact: true }).textContent());

test('E-24 メトロノームがテンポどおりに鳴り、録音中は音だけ止まる', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await openTab(page, 'メトロノーム');
  // マイクがオフでも使える。初期値は 60 BPM・4拍子
  await expect(panel(page)).toBeVisible();
  expect(await tempo(page)).toBe(60);
  await panel(page).getByLabel('テンポのスライダー').fill('120');
  expect(await tempo(page)).toBe(120);
  await panel(page).getByRole('button', { name: 'テンポを1上げる' }).click();
  await panel(page).getByRole('button', { name: 'テンポを1下げる' }).click();
  expect(await tempo(page)).toBe(120);
  await expect(panel(page).getByRole('list', { name: '拍' }).getByRole('listitem')).toHaveCount(4);

  // 鳴らすと拍が進む：120 BPM なら2秒で4拍（タイマーの揺れを見込んで ±1）
  await panel(page).getByRole('button', { name: 'メトロノームを鳴らす' }).click();
  await expect.poll(() => count(page)).toBeGreaterThan(0);
  const c0 = await count(page);
  await page.waitForTimeout(2000);
  const beats = (await count(page)) - c0;
  expect(beats).toBeGreaterThanOrEqual(3);
  expect(beats).toBeLessThanOrEqual(5);
  await expect(panel(page).locator('li[aria-current="step"]')).toHaveCount(1);

  // タップ：0.75秒ごとに5回押すと約80 BPM
  for (let i = 0; i < 5; i++) {
    await panel(page).getByRole('button', { name: 'タップ' }).click();
    if (i < 4) await page.waitForTimeout(750);
  }
  expect(Math.abs((await tempo(page)) - 80)).toBeLessThanOrEqual(4);

  // 録音画面に切り替えても鳴り続ける。録音中は音を止め、拍の表示は続ける
  await openTab(page, '録音');
  const strip = page.getByRole('region', { name: '鳴っているメトロノーム' });
  const stripCount = async () => Number(await strip.getAttribute('data-count'));
  await expect(strip).toHaveAttribute('data-sound', 'on');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await page.getByRole('button', { name: '録音を始める' }).click();
  await expect(strip).toHaveAttribute('data-sound', 'muted');
  await expect(strip).toContainText('録音中は音なし');
  const c1 = await stripCount();
  await expect.poll(stripCount, { timeout: 5000 }).toBeGreaterThan(c1 + 1);
  await page.getByRole('button', { name: '中止' }).click();
  await expect(strip).toHaveAttribute('data-sound', 'on');

  // 分析に切り替えても鳴り続け、帯から止められる
  await openTab(page, '分析');
  await expect(strip).toBeVisible();
  await strip.getByRole('button', { name: 'メトロノームを止める' }).click();
  await expect(strip).toHaveCount(0);

  // 設定は再読み込み後も残る（鳴らしているかどうかは残さない）
  await expect.poll(async () => (await savedPrefs(page))?.metronome).toMatchObject({ beatsPerBar: 4 });
  const bpm = ((await savedPrefs(page))?.metronome as { bpm: number }).bpm;
  expect(Math.abs(bpm - 80)).toBeLessThanOrEqual(4);
  await page.reload();
  await openTab(page, 'メトロノーム');
  await expect(panel(page)).toBeVisible();
  expect(await tempo(page)).toBe(bpm);
  await expect(panel(page).getByRole('button', { name: 'メトロノームを鳴らす' })).toBeVisible();
});
