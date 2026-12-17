import path from 'node:path';
import type { LaunchOptions } from '@playwright/test';

export const FIXTURE_DIR = path.resolve(import.meta.dirname, '../fixtures');

/**
 * Chromium の疑似マイクに WAV を流す起動オプション。
 * 起動オプションはブラウザ単位なので、音源ごとに spec ファイル（describe）を分ける。
 */
export function fakeMicLaunchOptions(fixture: string, opts: { loop?: boolean } = {}): LaunchOptions {
  const file = path.join(FIXTURE_DIR, fixture) + (opts.loop === false ? '%noloop' : '');
  return {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${file}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  };
}
