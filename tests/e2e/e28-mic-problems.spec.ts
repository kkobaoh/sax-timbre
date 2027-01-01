import { devices, expect, test, type Page } from '@playwright/test';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { denyMicrophone, failMicrophone, fixMicrophone, removeMediaDevices } from '../support/micStubs.ts';

/** E-28：マイクが使えない理由ごとに、日本語で次の操作を示す（F-36） */
test.use({ launchOptions: fakeMicLaunchOptions('tone-10s.wav') });

async function turnOn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'マイクをオンにする' }).click();
  const problem = page.getByRole('region', { name: 'マイクを開けませんでした' });
  await expect(problem).toBeVisible();
  return problem;
}

test('E-28 マイクがない。つないだ後にもう一度試せる', async ({ page }) => {
  await failMicrophone(page, 'NotFoundError', 'Requested device not found');
  const problem = await turnOn(page);
  await expect(problem).toContainText('マイクが見つかりません');
  await expect(problem).not.toContainText('Requested device');
  await fixMicrophone(page);
  await problem.getByRole('button', { name: 'もう一度試す' }).click();
  await expect(page.getByRole('button', { name: '録音を始める' })).toBeEnabled();
});

test('E-28 ほかのアプリが使用中', async ({ page }) => {
  await failMicrophone(page, 'NotReadableError', 'Could not start audio source');
  const problem = await turnOn(page);
  await expect(problem).toContainText('ほかのアプリ');
  await expect(problem).not.toContainText('Could not');
});

test('E-28 mediaDevices がない', async ({ page }) => {
  await removeMediaDevices(page);
  await expect(await turnOn(page)).toContainText('Chromeで開');
});

test.describe('アプリ内ブラウザ', () => {
  test.use({ userAgent: devices['Pixel 7'].userAgent.replace(')', '; wv)') });
  test('E-28 許可の手順ではなく、Chromeで開くよう案内する', async ({ page }) => {
    await denyMicrophone(page);
    const problem = await turnOn(page);
    await expect(problem).toContainText('アプリの中のブラウザ');
    await expect(problem).toContainText('Chromeで開');
    await expect(problem).not.toContainText('「権限」');
  });
});
