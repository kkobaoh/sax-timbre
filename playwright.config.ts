import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: './tests',
  testMatch: ['e2e/**/*.spec.ts', 'integration/**/*.spec.ts'],
  // 疑似マイクの音は、同時に走る重い計算（検証ラボの再計算など）で乱れることがあるため1つずつ実行する
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${PORT}`,
    permissions: ['microphone'],
    trace: 'off',
  },
  projects: [{ name: 'android-chromium', use: { ...devices['Pixel 7'] } }],
  // ビルド済みの本番用ファイル（.cloudflare/output）を、Cloudflareと同じ実行環境（workerd）で配信して確かめる。
  // ここではビルドしない：CIでは、E2Eで確かめたファイルをそのままデプロイするため
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
