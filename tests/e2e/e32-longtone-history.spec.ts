import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { decodeWav16 } from '../../src/infrastructure/export/wav.ts';
import { openTab } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { finish, openLongTone, resultRows } from '../support/longtone.ts';
import { median } from '../../src/domain/tuner/realtimeTuner.ts';
import { pitchTrack } from '../../src/domain/metrics/pitchTrack.ts';
import { DEFAULT_ANALYSIS } from '../../src/domain/model/params.ts';

/**
 * E-32：ロングトーンの記録を後から開き、WAVで書き出し、消す（F-42、F-43）
 * longtone-short.wav：58（+10セント）・57（−10セント）をつなげて2秒ずつ
 */
test.use({ launchOptions: fakeMicLaunchOptions('longtone-short.wav') });

const records = (page: Page) => page.getByRole('list', { name: 'ロングトーンの記録' }).getByRole('listitem');
const storedCounts = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((res) => { const r = indexedDB.open('sax-timbre'); r.onsuccess = () => res(r.result); });
  const count = (s: string) => new Promise<number>((res) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => res(r.result); });
  const out = [await count('longtones'), await count('audio')];
  db.close();
  return out;
});

test('E-32 これまでの記録を開き、書き出して、消す', async ({ page }) => {
  test.setTimeout(60_000);
  await openLongTone(page);
  await page.getByRole('button', { name: '始める' }).click();
  const main = page.getByRole('main', { name: '練習中' });
  await expect(main).toContainText('2音目を録音中', { timeout: 20_000 });
  await expect(main).toContainText('次の音を待っています', { timeout: 5000 });
  await finish(page);
  await page.getByRole('button', { name: '閉じる' }).click();

  // 再読み込みした後、マイクをオンにしなくても分析から開ける
  await page.reload();
  await openTab(page, '分析');
  await page.getByRole('button', { name: 'ロングトーンの記録' }).click();
  await expect(records(page)).toHaveCount(1);
  await expect(records(page).first()).toContainText('ソ（G4）から・2音');
  await expect(records(page).first()).toContainText(/0\.\d MB/);
  await records(page).first().getByRole('button').click();
  await expect(resultRows(page).getByLabel('高さのずれ')).toHaveText(['— → +10', '— → −10']);
  await expect(page.getByRole('button', { name: 'もう一度' })).toHaveCount(0);

  // 音を開くと、高さの線が計算されて出る。分け方も直せる
  await resultRows(page).nth(1).getByRole('button').first().click();
  await expect(resultRows(page).nth(1).getByRole('img', { name: 'この音の高さの動き' })).toBeVisible();
  await resultRows(page).nth(1).getByRole('button', { name: '前の音とつなげる' }).click();
  await expect(resultRows(page)).toHaveCount(1);

  // WAV：つなげて吹いた約4秒。前半は 58 の +10 セント
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'WAVを書き出す' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^longtone_G4_\d{8}-\d{6}\.wav$/);
  await expect(page.getByText(`${file.suggestedFilename()} を保存しました`)).toBeVisible();
  const wav = decodeWav16(new Uint8Array(await readFile((await file.path())!)));
  expect(Math.abs(wav.samples.length / wav.sampleRate - 4)).toBeLessThan(0.15);
  const hz = median(pitchTrack(wav.samples, wav.sampleRate, DEFAULT_ANALYSIS, 0, wav.sampleRate).values.filter((v) => v !== null));
  expect(Math.abs(1200 * Math.log2(hz / 442) + 1090)).toBeLessThan(2);

  // 直した分け方が残っている。始める前の画面からも開ける
  await page.getByRole('button', { name: '閉じる' }).click();
  await expect(records(page).first()).toContainText('1音');
  await page.getByRole('button', { name: '戻る' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '分析' })).toBeVisible();
  await openTab(page, '録音');
  await page.getByRole('button', { name: '半音ずつ下げるロングトーン' }).click();
  await page.getByRole('button', { name: 'これまでの記録' }).click();
  expect(await storedCounts(page)).toEqual([1, 1]);

  await records(page).first().getByRole('button').click();
  await page.getByRole('button', { name: 'この記録を消す' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '消す' }).click();
  await expect(page.getByText('ロングトーンの記録はまだありません。')).toBeVisible();
  expect(await storedCounts(page)).toEqual([0, 0]);
  await page.getByRole('button', { name: '戻る' }).click();
  await expect(page.getByRole('button', { name: '始める' })).toBeVisible();
});
