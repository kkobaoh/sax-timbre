# サックス音色解析アプリ

アルトサックスのロングトーンを、お手本や前回の自分と比べ、次に直す点を数値と波形で示す自分専用のAndroid向けWebアプリ。
録音・解析・保存はすべてスマホ内で行い、Cloudflareは画面のファイルを配信するだけ。

- 仕様：[docs/spec/](docs/spec/README.md)
- 図：[docs/diagrams/](docs/diagrams/README.md)
- 調査メモ：[docs/notes/](docs/notes/)

## 開発
Node.js 22.18 以上。

```bash
npm ci
npm run dev        # 開発サーバー（http://localhost:5173）
npm test           # 単体テスト（Vitest）
npm run e2e        # 合成音源を作り、本番ビルドを workerd で配信して E2E（Playwright）
npm run check      # lint → 層の依存・型検査・ビルド → 単体 → E2E（コミット前に全部）
```

| コマンド | 内容 |
|---|---|
| `npm run lint` | ESLint（層ごとの禁止事項を含む） |
| `npm run lint:arch` | dependency-cruiser で層の依存方向を検査 |
| `npm run typecheck` | 層ごとの tsconfig で型検査（domain・application はDOMの型なし） |
| `npm run build` | 上の2つが通ったときだけビルド |
| `npm run fixtures` | E2E用の合成WAVを `tests/fixtures/` に生成 |
| `npm run deploy` | ビルドして Cloudflare にデプロイ（`cf deploy --prebuilt`） |

## 層の構成
`src/` は内側から `domain` → `application` → `infrastructure`・`presentation`。組み立ては `src/composition/root.ts` だけで行う。
依存は外側から内側の一方向に限り、違反はビルドで失敗する（[08-architecture.md](docs/spec/08-architecture.md)）。

## マイクの確認
マイクはHTTPSか `localhost` でしか使えない。実機ではデプロイした公開URLで確かめる。

## デプロイ
`main` への push で CI が全テストを通したあと、自動でデプロイする。デプロイのジョブはビルドし直さず、テストのジョブでE2Eに使ったビルド成果物（`.cloudflare/output`）を受け取り、ハッシュが一致することを確かめてから `cf deploy --prebuilt` で送る。リポジトリの Secrets に次の2つが必要：
- `CLOUDFLARE_API_TOKEN`：Workers のスクリプトを編集できる権限のAPIトークン
- `CLOUDFLARE_ACCOUNT_ID`：CloudflareのアカウントID
