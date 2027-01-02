import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/presentation/global.css', 'utf8');
const read = (part: string) => Object.fromEntries([...part.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
const [lightCss, darkCss] = css.split("[data-theme='dark']") as [string, string];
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
        // 操作の文字はカードの上だけに置く。背景と薄い面では、枠として見えればよい（3:1）
        expect(contrast(c[fg]!, c[bg]!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(fg === 'mine' && bg !== 'surface' ? 3 : 4.5);
      }
    }
    expect(contrast(c['on-fill']!, c.fill!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c['on-bar']!, c.bar!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', c.rec!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.ok!, c['ok-soft']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('塗りがカードから見える（3:1 以上）', () => {
    expect(contrast(c.fill!, c.surface!)).toBeGreaterThanOrEqual(3);
  });
  it('自分の音と選んだ所は、別の色', () => {
    expect(c.plot).not.toBe(c.target);
  });
  it('カードの枠が背景から見える', () => {
    expect(contrast(c.line!, c.ground!)).toBeGreaterThanOrEqual(1.35);
  });
  it('グラフの線が、地の色と範囲の色から見える（3:1 以上）', () => {
    for (const bg of ['soft', 'band']) for (const fg of ['plot', 'target']) expect(contrast(c[fg]!, c[bg]!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(3);
    // ばらつきの線は、棒の中でも外でも見える
    for (const bg of ['surface', 'plot']) expect(contrast(c.spread!, c[bg]!), `spread / ${bg}`).toBeGreaterThanOrEqual(2);
  });
});

describe('アプリの枠の色', () => {
  it('theme-color と manifest が同じ色', () => {
    const html = readFileSync('index.html', 'utf8');
    expect([...html.matchAll(/name="theme-color" content="(#\w+)"/g)].map((m) => m[1])).toEqual([light.bar, dark.bar]);
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    expect([manifest.background_color, manifest.theme_color]).toEqual([light.ground, light.bar]);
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
