/** アイコンのSVGから、ホーム画面用のPNGを作る（npm run icons）。SVGを直したときだけ使い、できた画像もコミットする */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
for (const [svg, size, png] of [
  ['icon', 192, 'icon-192'],
  ['icon', 512, 'icon-512'],
  ['icon-maskable', 512, 'icon-maskable-512'],
] as const) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const source = readFileSync(new URL(`./${svg}.svg`, import.meta.url), 'utf8');
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${source}`);
  await page.screenshot({ path: `public/icons/${png}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
