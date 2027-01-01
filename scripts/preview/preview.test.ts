import { describe, expect, it } from 'vitest';
import config from '../../cloudflare.config.ts';
import { activeVersions, hideHosts, previewAlias, previewUrl, productionOrigin } from './preview.ts';

describe('試し用のURL', () => {
  it('ブランチ名を、URLに使える名前にする', () => {
    expect(previewAlias('claude/longtone-screen', 'sax-timbre')).toBe('claude-longtone-screen');
    expect(previewAlias('claude/Fix_A..B-', 'sax-timbre')).toBe('claude-fix-a-b');
    expect(previewAlias('1/あ', 'sax-timbre')).toBe('b-1');
  });
  it('長い名前は、アプリ名と合わせて63文字に収め、別のブランチと重ならない', () => {
    const a = previewAlias(`claude/${'x'.repeat(80)}a`, 'sax-timbre');
    const b = previewAlias(`claude/${'x'.repeat(80)}b`, 'sax-timbre');
    expect(`${a}-sax-timbre`.length).toBeLessThanOrEqual(63);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[a-z][a-z0-9-]*[a-z0-9]$/);
  });
  it('Cloudflare に送ったときの出力から、試し用のURLを得る', () => {
    const log = '│  Version Preview URL: https://1a2b3c4d-app.example.workers.dev\n│  Version Preview Alias URL: https://claude-x-app.example.workers.dev\n';
    expect(previewUrl(log, 'claude-x', 'app')).toBe('https://claude-x-app.example.workers.dev');
  });
  it('URLがない、または想定と違うときは失敗にする', () => {
    expect(() => previewUrl('Worker Version ID: 1', 'claude-x', 'app')).toThrow('プレビュー');
    expect(() => previewUrl('Version Preview Alias URL: https://app.example.workers.dev', 'claude-x', 'app')).toThrow('想定');
  });
  it('ビルド成果物の設定から、公開中のオリジンを得る', () => {
    const domain = { hostname: 'sax.example.com', production: true, previews: false };
    expect(productionOrigin(JSON.stringify({ domains: [domain], workersDev: false, previewUrls: true }))).toBe('https://sax.example.com');
    expect(() => productionOrigin('{}')).toThrow('ドメイン');
    expect(() => productionOrigin(JSON.stringify({ domains: [{ ...domain, previews: true }], workersDev: false, previewUrls: true }))).toThrow();
    expect(() => productionOrigin(JSON.stringify({ domains: [domain], workersDev: true, previewUrls: true }))).toThrow('workers.dev');
    expect(() => productionOrigin(JSON.stringify({ domains: [domain], workersDev: false }))).toThrow();
  });
  it('設定：本番は独自ドメインだけ。workers.dev の本番URLは止め、試し用のURLは使える', () => {
    expect((config as { worker: unknown }).worker).toMatchObject({
      domains: [{ hostname: 'sax.kkobaoh.com', production: true, previews: false }], workersDev: false, previewUrls: true,
    });
  });
  it('エラーにURLを出さない', () => {
    expect(() => previewUrl('Version Preview Alias URL: https://x-app.secret-name.workers.dev', 'claude-x', 'app')).not.toThrow(/secret-name/);
    expect(() => previewUrl('Version Preview Alias URL: https://x-app.secret-name.workers.dev', 'claude-x', 'app')).toThrow('想定');
  });
  it('失敗の原因を出すとき、workers.dev のURLとメールアドレスを隠す', () => {
    const text = 'NG https://app.secret-name.workers.dev/a と app.Secret-Name.WORKERS.DEV、me@example.com。code 10000';
    expect(hideHosts(text)).toBe('NG https://***.workers.dev/a と ***.workers.dev、***@***。code 10000');
  });
  it('公開中の版の番号だけを取り出す', () => {
    const list = { deployments: [{ id: 'd2', author_email: 'x@example.com', versions: [{ version_id: 'v2', percentage: 100 }] }, { id: 'd1', versions: [] }] };
    expect(activeVersions(JSON.stringify(list))).toBe('d2:v2@100');
    expect(activeVersions(JSON.stringify(list.deployments))).toBe('d2:v2@100');
    expect(() => activeVersions('{"deployments":[]}')).toThrow();
  });
});
