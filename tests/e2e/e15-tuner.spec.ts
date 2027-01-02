import { expect, test } from '@playwright/test';
import { openAndTurnOnMic } from '../support/app.ts';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';
import { readTunerCents } from '../support/tuner.ts';

/** E-15：+20セントの音源で、正しい音名と +20（±3）セント（F-21） */
test.use({ launchOptions: fakeMicLaunchOptions('sharp20.wav') });

test('E-15 +20セントの音源', async ({ page }) => {
  await openAndTurnOnMic(page);
  const display = page.getByRole('status', { name: 'チューナーの表示' });
  await expect(display).toContainText('音を待っています');

  const cents = await readTunerCents(page);
  expect(Math.abs(cents - 20)).toBeLessThanOrEqual(3);
  await expect(display.getByLabel('音名')).toHaveText('G');
  await expect(display).toContainText('ソ');
  await expect(display).toContainText('実音 B♭3');
  await expect(display).toContainText(/少し高い|高い/);
});
