import { createHash } from 'node:crypto';

/** ブランチ名から、試し用のURLの頭に付ける名前を作る。DNSの1区切りは「名前-アプリ名」で63文字まで */
export function previewAlias(branch: string, app: string): string {
  const max = 63 - app.length - 1;
  let name = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!/^[a-z]/.test(name)) name = `b-${name}`.replace(/-+$/, '');
  if (name.length <= max) return name;
  const hash = createHash('sha256').update(branch).digest('hex').slice(0, 8);
  return `${name.slice(0, max - 9).replace(/-+$/, '')}-${hash}`;
}

/** 送ったときの出力から、試し用のURLを得る */
export function previewUrl(log: string, alias: string, app: string): string {
  const found = /Version Preview Alias URL:\s*(https:\/\/\S+)/.exec(log)?.[1];
  if (!found) throw new Error(`試し用のURLが出ませんでした。Cloudflare の ${app} でプレビューURLが無効になっている可能性があります`);
  const { host, origin } = new URL(found);
  if (!host.startsWith(`${alias}-${app}.`)) throw new Error('試し用のURLが想定と違います');
  return origin;
}

/** ビルド成果物の設定（worker.config.json）から、公開中のオリジンを得る。デプロイで公開の状態が変わる設定なら失敗にする */
export function productionOrigin(json: string): string {
  type Domain = { hostname: string; production: boolean; previews: boolean };
  const c = JSON.parse(json) as { domains?: Domain[]; workersDev?: boolean; previewUrls?: boolean };
  const [domain, ...others] = c.domains ?? [];
  if (!domain || others.length > 0 || !domain.production || domain.previews) throw new Error('本番のドメインの設定が想定と違います');
  if (c.workersDev !== false) throw new Error('workers.dev の本番URLを止める設定がありません');
  if (c.previewUrls !== true) throw new Error('試し用のURLを使う設定がありません');
  return `https://${domain.hostname}`;
}

/** ログは誰でも見られるので、アカウントのサブドメインとメールアドレスを隠す */
export function hideHosts(text: string): string {
  return text.replace(/[a-z0-9-]+(\.[a-z0-9-]+)*\.workers\.dev/gi, '***.workers.dev').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '***@***');
}

/** 公開中のデプロイと版の番号。元の一覧には作者のメールアドレスが入るので、番号だけを使う */
export function activeVersions(json: string): string {
  type Deployment = { id: string; versions: { version_id: string; percentage: number }[] };
  const data = JSON.parse(json) as Deployment[] | { deployments: Deployment[] };
  const first = (Array.isArray(data) ? data : data.deployments)[0];
  if (!first) throw new Error('公開中のデプロイが見つかりません');
  return `${first.id}:${first.versions.map((v) => `${v.version_id}@${v.percentage}`).join(',')}`;
}
