import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { analyzeRecording } from '../../src/domain/metrics/analyze.ts';
import { DEFAULT_ANALYSIS, DEFAULT_SEGMENTATION } from '../../src/domain/model/params.ts';
import { segmentAll } from '../../src/domain/segmentation/segmenter.ts';
import { decodeWav16 } from '../../src/infrastructure/export/wav.ts';
import { openAndTurnOnMic, openDetail, openResultView, openTab, overflowY, resultValue } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * E-05：ロングトーン3回の音源を録音（F-05、F-06）
 * 3回に区切られ自動停止する。指標が既知の値（音源ファイルを同じ計算で解析した値）の許容範囲（09 §9.4）
 */
test.use({ launchOptions: fakeMicLaunchOptions('three-takes.wav', { loop: false }) });

async function expected() {
  const wav = decodeWav16(new Uint8Array(await readFile(path.resolve(import.meta.dirname, '../fixtures/three-takes.wav'))));
  const seg = segmentAll(wav.samples, wav.sampleRate, DEFAULT_SEGMENTATION, null);
  return analyzeRecording(
    { samples: wav.samples, sampleRate: wav.sampleRate, takes: seg.takes, note: 'G4', referencePitchHz: 442, computedAt: '', segmentation: { backgroundDb: seg.backgroundDb, thresholdDb: seg.thresholdDb, tooShort: seg.tooShort } },
    DEFAULT_ANALYSIS,
  ).summary;
}

/** 指標の表の「平均 ± ばらつき」の平均 */
async function metric(page: Page, label: string): Promise<number> {
  await openResultView(page, /明るさ|息/.test(label) ? '音色' : /音量/.test(label) ? '音量' : '高さ');
  const text = await page.getByRole('table', { name: '指標の表' }).getByRole('row', { name: new RegExp(`^${label}`) }).getByRole('cell').textContent();
  const m = (text ?? '').replace('−', '-').match(/-?\d+(\.\d+)?/);
  if (!m) throw new Error(`読めません：${text}`);
  return Number(m[0]);
}

test('E-05 ロングトーン3回で自動停止し、指標が既知の値に近い', async ({ page }) => {
  test.setTimeout(90_000);
  const exp = await expected();
  await openAndTurnOnMic(page);
  // 起動直後の疑似マイクは音が乱れる（約10ミリ秒の重複）ことがあるため、少し待ってから始める。
  // 先頭の無音2秒の中で始めるので、録音開始直前1秒の背景音も取れる（実際の使い方と同じ）
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '録音を始める' }).click();
  await expect(page.getByRole('list', { name: '取れた回数' }).locator('li[data-state="done"]')).toHaveText([/^1回目 [45]\.\d秒$/], { timeout: 15_000 });
  // 音源のピークは 0.4（約 −8 dBFS）
  await expect(page.getByLabel('音割れと余裕')).toHaveText(/^音割れなし・上限まで [78]\.\d dB$/);
  // 停止を押さずに、3回目が終わると自動で結果に移る
  await expect(page.getByRole('heading', { level: 1, name: '録音の結果' })).toBeVisible({ timeout: 30_000 });
  const rows = page.getByRole('region', { name: '回ごとの結果' }).getByRole('listitem');
  await expect(rows).toHaveCount(3, { timeout: 15_000 });
  await expect(rows.first()).toHaveText(/^1回目 [45]\.\d秒[+−±]\d+\d+\.\d$/);
  await rows.first().getByRole('button').click();
  await expect(rows.first().getByRole('button', { pressed: true })).toContainText('止める');
  await rows.first().getByRole('button').click();
  await openDetail(page);
  await expect(page.getByText(/・3回$/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('table', { name: '指標の表' })).toBeVisible();

  // 「音色」のほかは、スクロールせずに操作のボタンまで入る
  for (const v of ['音量', '情報', '高さ'] as const) {
    await openResultView(page, v);
    expect(await overflowY(page), v).toBeLessThanOrEqual(0);
  }

  const brightness = await metric(page, '明るさ');
  expect(Math.abs(brightness - exp.brightness!.mean) / exp.brightness!.mean).toBeLessThanOrEqual(0.03);
  expect(Math.abs((await metric(page, '息の成分')) - exp.hnrDb!.mean)).toBeLessThanOrEqual(3);
  expect(Math.abs((await metric(page, 'ピッチの揺れ')) - exp.pitchSdCents!.mean)).toBeLessThanOrEqual(2);
  expect(Math.abs((await metric(page, '音量の揺れ')) - exp.levelSdDb!.mean)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(await metric(page, '高さのずれ'))).toBeLessThanOrEqual(5);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await resultValue(page, 'いちばん大きい音')).toMatch(/上限まで [78]\.\d dB、余裕あり/);
  expect(await resultValue(page, '上限までの余裕')).toMatch(/^1回目 [78]\.\d dB・2回目 [78]\.\d dB・3回目 [78]\.\d dB$/);

  // 保存すると分析の一覧に出て、再読み込み後も残る（IndexedDB）
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toHaveCount(0);
  await page.reload();
  await openTab(page, '分析');
  const list = page.getByRole('list', { name: '保存した録音' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await list.getByRole('listitem').first().getByRole('button').first().click();
  await expect(page.getByRole('table', { name: '指標の表' })).toBeVisible({ timeout: 15_000 });
  expect(await metric(page, '明るさ')).toBe(brightness);
});
