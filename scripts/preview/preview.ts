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

/** 送ったときの出力から、試し用のURLと、公開中のURLを得る。同じオリジンなら失敗にする */
export function previewUrls(log: string, alias: string, app: string): { preview: string; production: string } {
  const found = /Version Preview Alias URL:\s*(https:\/\/\S+)/.exec(log)?.[1];
  if (!found) throw new Error(`試し用のURLが出ませんでした。Cloudflare の ${app} でプレビューURLが無効になっている可能性があります`);
  const { host } = new URL(found);
  const prefix = `${alias}-${app}.`;
  if (!host.startsWith(prefix)) throw new Error(`試し用のURLが想定と違います`);
  const preview = `https://${host}`, production = `https://${app}.${host.slice(prefix.length)}`;
  if (new URL(preview).origin === new URL(production).origin) throw new Error('試し用のURLが公開中のものと同じです');
  return { preview, production };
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
