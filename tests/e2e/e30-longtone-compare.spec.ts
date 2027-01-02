import { expect, test, type Page } from '@playwright/test';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { finish, openLongTone, resultRows } from '../support/longtone.ts';

/**
 * E-30：前回と今回を並べ、分け方を直す（F-40、F-41）
 * longtone-short.wav：無音4秒、58（+10セント）・57（−10セント）をつなげて2秒ずつ、無音2秒。繰り返す
 */
test.use({ launchOptions: fakeMicLaunchOptions('longtone-short.wav') });

/** 1回分（2音）を録って終わる */
async function practise(page: Page) {
  const main = page.getByRole('main', { name: '録音中' });
  await expect(main).toContainText('2音目を録音中', { timeout: 20_000 });
  await expect(main).toContainText('次の音を待っています', { timeout: 5000 });
  await finish(page);
}
const values = (page: Page, name: string) => resultRows(page).getByLabel(name);

test('E-30 前回→今回を並べ、つなげる・分ける・始めの音を直す', async ({ page }) => {
  test.setTimeout(90_000);
  await openLongTone(page);
  await page.getByRole('button', { name: 'ロングトーンを始める' }).click();
  await practise(page);
  await expect(resultRows(page)).toHaveCount(2);
  await expect(values(page, '高さのずれ')).toHaveText(['— → +10', '— → −10']);

  await page.getByRole('button', { name: 'もう一度' }).click();
  await practise(page);
  await expect(values(page, '高さのずれ')).toHaveText(['+10 → +10', '−10 → −10']);
  await expect(values(page, '揺れ')).toHaveText([/^\d+\.\d → \d+\.\d$/, /^\d+\.\d → \d+\.\d$/]);
  for (const word of ['減っ', '増え', '良く', '悪く']) await expect(page.getByRole('main')).not.toContainText(word);

  // 10音が1画面に並ぶ高さ（15 §15.1）：見出しと操作を除いた残りに、10行が入る
  await page.setViewportSize({ width: 412, height: 732 });
  const box = async (l: ReturnType<typeof resultRows>) => (await l.boundingBox())!;
  const [first, second] = [await box(resultRows(page).nth(0)), await box(resultRows(page).nth(1))];
  const bottom = await box(page.getByRole('button', { name: 'もう一度' }));
  expect(first.y + (second.y - first.y) * 10).toBeLessThanOrEqual(bottom.y);
  expect(second.height).toBeGreaterThanOrEqual(40);

  // 聴き比べ
  const row = (i: number) => resultRows(page).nth(i);
  await row(1).getByRole('button', { name: /ファ♯/ }).click();
  await row(1).getByRole('button', { name: '前回を聴く' }).click();
  await expect(row(1).getByRole('button', { name: '止める' })).toBeVisible();
  await expect(row(1).getByRole('button', { name: '前回を聴く' })).toBeVisible({ timeout: 5000 });
  await row(1).getByRole('button', { name: '今回を聴く' }).click();
  await row(1).getByRole('button', { name: '止める' }).click();

  // つなげる：2音が1つになり、揺れが大きく出る
  await row(1).getByRole('button', { name: '前の音とつなげる' }).click();
  await expect(resultRows(page)).toHaveCount(1);
  // 分ける：まん中で分けると元の2音に戻る
  await row(0).getByRole('button', { name: 'ソ', exact: false }).first().click();
  await expect(row(0).getByRole('button', { name: '前の音とつなげる' })).toBeDisabled();
  await row(0).getByRole('button', { name: 'ここで分ける' }).click();
  await expect(resultRows(page)).toHaveCount(2);
  await expect(values(page, '高さのずれ')).toHaveText(['+10 → +10', '−10 → −10']);

  // 始めの音を1オクターブ上にすると、前回の音とは別の音になる
  await page.getByLabel('始めの音').selectOption('70');
  await expect(values(page, '高さのずれ')).toHaveText(['— → +10', '— → −10']);
  await page.getByLabel('始めの音').selectOption('58');
  await expect(values(page, '高さのずれ')).toHaveText(['+10 → +10', '−10 → −10']);

  // 今回を消しても、再読み込み後に1回目が「前回」になる
  await page.getByRole('button', { name: 'この記録を消す' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '消す' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '練習' })).toBeVisible();
  await openLongTone(page);
  await page.getByRole('button', { name: 'ロングトーンを始める' }).click();
  await practise(page);
  await expect(values(page, '高さのずれ')).toHaveText(['+10 → +10', '−10 → −10']);
});
