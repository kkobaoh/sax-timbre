import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/presentation/global.css', 'utf8');
const read = (part: string) => Object.fromEntries([...part.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
const [lightCss, darkCss] = css.split('prefers-color-scheme: dark') as [string, string];
const light = read(lightCss);
const dark = { ...light, ...read(darkCss) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe.each([['明るい', light], ['暗い', dark]])('色（03 §3.1.1）：%s', (_, c) => {
  it('文字が読める（4.5:1 以上）', () => {
    for (const bg of ['ground', 'surface', 'soft']) {
      for (const fg of ['ink', 'ink-sub', 'mine', 'target', 'ok', 'off', 'rec-line']) {
        // 茶の文字は背景に直接置かず、面の上に置く（枠と印は 3:1 でよい）
        expect(contrast(c[fg]!, c[bg]!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(fg === 'mine' && bg === 'ground' ? 3 : 4.5);
      }
    }
    expect(contrast(c['on-mine']!, c.mine!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', c.rec!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.ok!, c['ok-soft']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('カードの枠が背景から見える', () => {
    expect(contrast(c.line!, c.ground!)).toBeGreaterThanOrEqual(1.35);
  });
  it('グラフの線が、地の色と範囲の色から見える（3:1 以上）', () => {
    for (const bg of ['soft', 'band']) for (const fg of ['mine', 'target']) expect(contrast(c[fg]!, c[bg]!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(3);
  });
});

describe('アプリの枠の色', () => {
  it('theme-color と manifest が同じ色', () => {
    const html = readFileSync('index.html', 'utf8');
    expect([...html.matchAll(/name="theme-color" content="(#\w+)"/g)].map((m) => m[1])).toEqual([light.surface, dark.surface]);
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    expect([manifest.background_color, manifest.theme_color]).toEqual([light.ground, light.surface]);
  });
  it('明るい背景は、アイコンの地の色と同じ', () => {
    expect(readFileSync('scripts/icons/icon.svg', 'utf8').toLowerCase()).toContain(light.ground);
  });
  it('色は global.css だけで決める', () => {
    for (const f of ['App.module.css', 'components/Panel.module.css', 'screens/Screen.module.css', 'screens/LongTone.module.css', 'screens/Practice.module.css']) {
      expect(readFileSync(`src/presentation/${f}`, 'utf8').match(/#[0-9a-fA-F]{3,8}\b/g), f).toBeNull();
    }
  });
});
