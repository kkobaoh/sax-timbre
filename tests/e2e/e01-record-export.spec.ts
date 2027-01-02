import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { decodeWav16 } from '../../src/infrastructure/export/wav.ts';
import { openAndTurnOnMic, openDetail, openResultView, resultValue } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { cents, estimatePitch, loudestSection } from '../support/pitch.ts';

/**
 * E-01：録音して停止し、WAVを書き出す（F-01、F-04）
 * tone-10s.wav：無音2秒＋実音B♭3（A=442、約234.14 Hz）の持続音10秒
 */
test.use({ launchOptions: fakeMicLaunchOptions('tone-10s.wav') });

const BB3_442 = 442 * 2 ** ((58 - 69) / 12);

test('E-01 録音して停止し、WAVを書き出す', async ({ page }) => {
  await openAndTurnOnMic(page);
  // 疑似マイクはマイクを開いた時点から再生される。先頭の無音2秒が過ぎるのを待つ
  await page.waitForTimeout(2500);

  await page.getByRole('button', { name: '録音を始める' }).click();
  const t0 = Date.now();
  await expect(page.getByText(/録音中 0:0[1-9]/)).toBeVisible();
  await page.waitForTimeout(3000 - (Date.now() - t0));
  await page.getByRole('button', { name: '停止' }).click();
  const elapsed = (Date.now() - t0) / 1000;

  await openDetail(page);
  const shownRate = Number((await resultValue(page, 'サンプルレート')).replace(/\D/g, ''));
  expect(shownRate).toBeGreaterThan(8000);
  expect(await resultValue(page, '途切れ')).toBe('なし');
  expect(await resultValue(page, '音割れ')).toBe('なし');
  await openResultView(page, '音量');
  await expect(page.getByRole('img', { name: '音量の時間変化のグラフ' })).toBeVisible();

  // 再生と停止
  await page.getByRole('button', { name: '再生', exact: true }).click();
  await page.getByRole('button', { name: '再生を止める' }).click();
  await expect(page.getByRole('button', { name: '再生', exact: true })).toBeVisible();

  // 書き出し
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'WAVを書き出す' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^sax_G4_\d{8}-\d{6}\.wav$/);
  const wav = decodeWav16(new Uint8Array(await readFile((await download.path())!)));

  const seconds = wav.samples.length / wav.sampleRate;
  expect(wav.channels).toBe(1);
  expect(wav.sampleRate).toBe(shownRate);
  expect(Math.abs(seconds - elapsed)).toBeLessThan(0.2);
  expect(await resultValue(page, '長さ')).toBe(`${seconds.toFixed(1)} 秒`);

  const f0 = estimatePitch(loudestSection(wav.samples, wav.sampleRate, 1), wav.sampleRate);
  expect(Math.abs(cents(f0, BB3_442))).toBeLessThan(5);
  await expect(page.getByRole('status').filter({ hasText: download.suggestedFilename() })).toBeVisible();

  // 保存していないので、録り直すときに確認が出る（D8）
  await page.getByRole('button', { name: '録り直す' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '保存せずに録り直す' }).click();
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
});
