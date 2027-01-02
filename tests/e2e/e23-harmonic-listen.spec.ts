import { expect, test } from '@playwright/test';
import { openAndTurnOnMic, openDetail, openResultView } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * E-23：倍音を変えて聴く（F-30、F-31、13-listen.md）
 * 倍音を変えると明るさの変更後の値が変わり、元に戻すと戻る。元の録音・加工・合成がそれぞれ再生でき、止められる
 */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes.wav', { loop: false }) });

test('E-23 倍音を変えて、録音の加工（A）と合成（B）を聴ける', async ({ page }) => {
  test.setTimeout(90_000);
  await openAndTurnOnMic(page);
  await page.waitForTimeout(1500); // E-05 と同じ理由（起動直後の疑似マイクの乱れ）
  await page.getByRole('button', { name: '録音を始める' }).click();
  await openDetail(page, 45_000);

  await openResultView(page, '音色');
  const section = page.getByRole('region', { name: '倍音を変えて聴く' });
  await expect(section).toBeVisible({ timeout: 15_000 });
  await section.getByRole('button', { name: '倍音を変えて聴く' }).click();
  await expect(section.getByLabel('元にするテイク')).toHaveValue('0');
  const sliders = section.getByRole('list', { name: '倍音の大きさ' }).getByRole('slider');
  await expect(sliders).toHaveCount(15);

  const brightness = section.getByLabel('明るさ（元と変更後）');
  const values = async () => {
    const m = ((await brightness.textContent()) ?? '').match(/元 ([\d.]+) → 変更後 ([\d.]+)/);
    if (!m) throw new Error('明るさが読めません');
    return { original: Number(m[1]), edited: Number(m[2]) };
  };
  const start = await values();
  expect(start.edited).toBe(start.original);
  await expect(section.getByRole('button', { name: '元に戻す' })).toBeDisabled();

  // 高い倍音（第10倍音）を大きくすると明るくなり、元の値が添えられる
  await section.getByLabel('第10倍音').fill('-5');
  await expect(section.getByText(/^元 −\d+ dB$/)).toHaveCount(1);
  expect((await values()).edited).toBeGreaterThan(start.original);
  // 別の中身を見て戻っても、変えた値が残る
  await openResultView(page, '高さ');
  await expect(section).toBeHidden();
  await openResultView(page, '音色');
  await expect(section.getByLabel('第10倍音')).toHaveValue('-5');

  // 加工した録音（A）：再生中は「止める」になり、止められる
  await section.getByRole('button', { name: '加工した録音（A）' }).click();
  await expect(section.getByRole('status')).toHaveText('再生中：加工した録音（A）');
  await section.getByRole('button', { name: '止める' }).click();
  await expect(section.getByRole('status')).toHaveText('');

  // 合成音（B）は3秒で終わる
  await section.getByRole('button', { name: '合成音（B）' }).click();
  await expect(section.getByRole('status')).toHaveText('再生中：合成音（B）');
  await expect(section.getByRole('status')).toHaveText('', { timeout: 10_000 });

  // 元の録音を鳴らしている途中で別の音にすると、表示も切り替わる
  await section.getByRole('button', { name: '元の録音' }).click();
  await expect(section.getByRole('status')).toHaveText('再生中：元の録音');
  await section.getByRole('button', { name: '合成音（B）' }).click();
  await expect(section.getByRole('status')).toHaveText('再生中：合成音（B）');
  await section.getByRole('button', { name: '止める' }).click();
  await expect(section.getByRole('status')).toHaveText('');

  // 元に戻す
  await section.getByRole('button', { name: '元に戻す' }).click();
  expect(await values()).toEqual(start);
  await expect(section.getByText(/^元 −\d+ dB$/)).toHaveCount(0);

  // 別のテイクを選ぶと、そのテイクの値で始まる
  await section.getByLabel('第10倍音').fill('-5');
  await section.getByLabel('元にするテイク').selectOption('1');
  await expect(section.getByText(/^元 −\d+ dB$/)).toHaveCount(0);
  await expect(section.getByRole('button', { name: '元に戻す' })).toBeDisabled();
});
