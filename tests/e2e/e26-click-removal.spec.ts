import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { decodeWav16 } from '../../src/infrastructure/export/wav.ts';
import { openTab } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { readTunerCents } from '../support/tuner.ts';

/**
 * E-26：マイクに入ったメトロノームの音を取り除く（F-34、14-metronome.md §14.6）
 * tone-with-clicks.wav：実音B♭3の持続音に、0.5秒ごとのクリックを混ぜた音源
 */
test.use({ launchOptions: fakeMicLaunchOptions('tone-with-clicks.wav') });

const F0 = 442 * 2 ** (-11 / 12);

/** 20 ms ごとに測った、その高さの成分の最大（dB） */
function peakDbAt(x: Float32Array, fs: number, hz: number): number {
  const n = Math.round(0.02 * fs);
  let max = 0;
  for (let at = 0; at + n <= x.length; at += n / 2) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
      re += w * x[at + i]! * Math.cos((2 * Math.PI * hz * i) / fs);
      im += w * x[at + i]! * Math.sin((2 * Math.PI * hz * i) / fs);
    }
    max = Math.max(max, Math.hypot(re, im) / n);
  }
  return 20 * Math.log10(max + 1e-9);
}

async function recordAndExport(page: Page) {
  await openTab(page, '録音');
  await page.getByRole('button', { name: '録音を始める' }).click();
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: '停止' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '結果' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'WAVを書き出す' }).click();
  const wav = decodeWav16(new Uint8Array(await readFile((await (await download).path())!)));
  await page.getByRole('button', { name: '録り直す' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '保存せずに録り直す' }).click();
  return { click: Math.max(...[9000, 10000, 11000, 12000].map((hz) => peakDbAt(wav.samples, wav.sampleRate, hz))), tone: peakDbAt(wav.samples, wav.sampleRate, F0) };
}

test('E-26 メトロノームの音を録音とチューナーから取り除く', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await openTab(page, 'メトロノーム');
  await page.getByRole('switch', { name: '録音中も音を鳴らす' }).check();
  await openTab(page, 'チューナー');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  await readTunerCents(page); // 先頭の無音が終わるまで待つ

  // 鳴らしていないときは何も取り除かない（音源のクリックが残る）
  const off = await recordAndExport(page);
  expect(off.click).toBeGreaterThan(-60);

  await openTab(page, 'メトロノーム');
  await page.getByRole('button', { name: 'メトロノームを鳴らす' }).click();
  // マイクを使わない画面では木の音、チューナーでは取り除ける音
  const strip = page.getByRole('region', { name: '鳴っているメトロノーム' });
  await openTab(page, '分析');
  await expect(strip).toHaveAttribute('data-click', 'wood');
  await openTab(page, 'チューナー');
  await expect(strip).toHaveAttribute('data-click', 'shaker');
  expect(Math.abs(await readTunerCents(page))).toBeLessThanOrEqual(3);
  const on = await recordAndExport(page);
  expect(off.click - on.click).toBeGreaterThan(30);
  expect(Math.abs(on.tone - off.tone)).toBeLessThan(0.5);
});
