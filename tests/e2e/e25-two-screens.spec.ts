import { expect, test, type Page } from '@playwright/test';
import { closeSheet, openAndTurnOnMic, openDetail, openSheet, openTab, overflowY } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * E-25：練習（チューナー・メトロノーム・録音）と分析の2画面（F-33、03-screens.md）
 * 録音中は分析を開けない。短い結果から詳しい結果を開け、次の録音に進める。広い画面と暗い設定でも開く
 */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes.wav', { loop: false }) });

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('E-25 練習と分析を切り替え、録音の結果を見る', async ({ page }) => {
  test.setTimeout(60_000);
  await openAndTurnOnMic(page);
  const nav = page.getByRole('navigation', { name: '画面の切り替え' });
  await expect(nav.getByRole('button')).toHaveText(['練習', '分析']);
  const heading = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  for (const name of ['分析', '練習'] as const) {
    await openTab(page, name);
    await expect(heading(name)).toBeVisible();
  }
  // 1つの画面に、上からチューナー・メトロノーム・録音。スクロールせずに録音ボタンまで入る
  const tops = await Promise.all(['チューナー', 'メトロノーム', '録音'].map(async (n) => (await region(page, n).boundingBox())!.y));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(await overflowY(page)).toBeLessThanOrEqual(0);
  expect(await overflowX(page)).toBeLessThanOrEqual(0);

  // 設定から吹き方を登録して選ぶと、設定に戻る
  const settings = await openSheet(page, '設定', '設定');
  await settings.getByRole('button', { name: /^吹き方/ }).click();
  const style = page.getByRole('dialog', { name: '吹き方' });
  await style.getByLabel('新しい吹き方の名前').fill('浅め');
  await style.getByRole('button', { name: '吹き方を登録' }).click();
  await expect(settings.getByRole('button', { name: /^吹き方/ })).toContainText('浅め');
  await closeSheet(settings);

  // 録音中は分析を開けない
  await page.getByRole('button', { name: '録音を始める' }).click();
  await expect(nav.getByRole('button', { name: '分析' })).toBeDisabled();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '停止' }).click();

  // 短い結果。保存しないで戻るときは確かめる
  await expect(heading('録音の結果')).toBeVisible();
  await expect(page.getByText('まだ保存していません。')).toBeVisible();
  await page.getByRole('button', { name: '練習に戻る' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'やめる' }).click();
  // 分析には詳しい結果が出る。切り替えても、保存していない結果が残っている
  await openDetail(page);
  await expect(nav.getByRole('button', { name: '分析' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('浅め')).toBeVisible();
  await openTab(page, '練習');
  await page.getByRole('button', { name: '保存する' }).click();
  await expect(page.getByText('保存しました。分析の一覧から開けます。')).toBeVisible();
  await page.getByRole('button', { name: '練習に戻る' }).click();
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
  await openTab(page, '分析');
  await expect(page.getByRole('list', { name: '保存した録音' }).getByRole('listitem')).toHaveCount(1);
});

/** スクロールせず、録音の枠のすぐ下が切り替えのボタンになる（下が空かない） */
async function expectFits(page: Page, when: string) {
  for (const [width, height] of [[320, 568], [360, 560], [360, 640], [360, 701], [360, 730], [412, 732], [412, 745], [412, 839], [412, 915], [500, 800]] as const) {
    await page.setViewportSize({ width, height });
    const at = `${when} ${width}×${height}`;
    expect(await overflowY(page), `${at} 縦`).toBeLessThanOrEqual(0);
    expect(await overflowX(page), `${at} 横`).toBeLessThanOrEqual(0);
    const record = (await region(page, '録音').boundingBox())!;
    const nav = (await page.getByRole('navigation', { name: '画面の切り替え' }).boundingBox())!;
    const gap = nav.y - record.y - record.height;
    expect(gap, `${at} 下の空き`).toBeGreaterThanOrEqual(0);
    expect(gap, `${at} 下の空き`).toBeLessThanOrEqual(16);
  }
}

test('E-25 画面の高さが違っても、スクロールせず下も空かない', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '案内を閉じる' }).click();
  const takes = page.getByRole('button', { name: '1音を3回' });
  const longTone = page.getByRole('button', { name: 'ロングトーン', exact: true });
  await expectFits(page, 'オフ・1音を3回');
  await longTone.click();
  await expectFits(page, 'オフ・ロングトーン');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await expect(page.getByRole('button', { name: 'ロングトーンを始める' })).toBeEnabled();
  await expectFits(page, 'オン・ロングトーン');
  await takes.click();
  await expectFits(page, 'オン・1音を3回');
});

test.describe('広い画面・暗い設定', () => {
  test.use({ viewport: { width: 1024, height: 768 }, colorScheme: 'dark' });
  test('E-25 左にチューナー、右にメトロノームと録音', async ({ page }) => {
    await openAndTurnOnMic(page);
    const [tuner, metronome, record] = await Promise.all(['チューナー', 'メトロノーム', '録音'].map(async (n) => (await region(page, n).boundingBox())!));
    expect(tuner!.x + tuner!.width).toBeLessThanOrEqual(metronome!.x);
    expect(metronome!.x).toBe(record!.x);
    expect(metronome!.y).toBeLessThan(record!.y);
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(31, 26, 20)');
  });
});
