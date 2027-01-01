/**
 * 試し用のURLを作るときの補助（.github/workflows/ci.yml の preview ジョブ）
 *   alias                         ブランチ名（GITHUB_REF_NAME）から名前を作って出す
 *   active                        標準入力のデプロイ一覧から、公開中の版の番号だけを出す
 *   explain <ログ>                 cf の出力を、URLとメールアドレスを隠して出す
 *   check <ログ> <前の版> <後の版>  公開中の版が変わらず、試し用のURLで送ったファイルが出ることを確かめる
 *
 * リポジトリが公開でログは誰でも見られる。URLのサブドメインは出さず、名前だけを出す
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { activeVersions, hideHosts, previewAlias, previewUrl, productionOrigin } from './preview.ts';

const APP = 'sax-timbre';
const BUILD = '.cloudflare/output/v1/workers/default';
const alias = previewAlias(process.env['GITHUB_REF_NAME'] ?? '', APP);
const [command, ...args] = process.argv.slice(2);

if (command === 'alias') {
  console.log(alias);
} else if (command === 'active') {
  let out: string;
  try {
    out = activeVersions(readFileSync(0, 'utf8'));
  } catch {
    // 元の内容（メールアドレスを含む）をエラーに出さない
    console.error('公開中の版の番号を読み取れませんでした');
    process.exit(1);
  }
  console.log(out);
} else if (command === 'explain') {
  console.log(hideHosts(readFileSync(args[0]!, 'utf8')));
} else if (command === 'check') {
  const [logFile, before, after] = args as [string, string, string];
  const preview = previewUrl(readFileSync(logFile, 'utf8'), alias, APP);
  const production = productionOrigin(readFileSync(`${BUILD}/worker.config.json`, 'utf8'));
  if (preview === production) throw new Error('試し用のURLが公開中のものと同じです');
  if (!before || before !== after) throw new Error(`公開中の版が変わりました：${before} → ${after}`);
  await waitFor(`${preview}/`, readFileSync(`${BUILD}/assets/index.html`));
  const assets = ['/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];
  await Promise.all(assets.map((path) => waitFor(preview + path, readFileSync(BUILD + '/assets' + path))));
  const lines = [
    `## 試し用の版：${alias}`, '',
    '- URLの組み立て方は README の「デプロイ」にあります（ログは誰でも見られるので、ここには出しません）',
    `- 公開中のアプリ（${production}）とは別のオリジンなので、録音と設定の保存場所も別です`,
    '- 画面の入口、アプリの名前、アイコンは、送ったファイルと同じです',
    `- 公開中の版は変わっていません（${after}）`,
  ];
  console.log(lines.join('\n'));
  if (process.env['GITHUB_STEP_SUMMARY']) appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `${lines.join('\n')}\n`);
} else {
  throw new Error(`使い方が違います：${command ?? ''}`);
}

/** 行き渡るまで少しかかるので、送ったファイルと同じ内容になるまで待つ（最長2分） */
async function waitFor(url: string, expected: Buffer): Promise<void> {
  let last = '';
  for (let i = 0; i < 24; i++) {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (res.ok && expected.equals(Buffer.from(await res.arrayBuffer()))) return;
      last = `HTTP ${res.status}`;
    } catch {
      last = '接続できない';
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`試し用のURLで、送ったファイルを確かめられませんでした（${last}）`);
}
