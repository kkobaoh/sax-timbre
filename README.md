# サックス音色解析アプリ

アルトサックスのロングトーンを録音し、倍音のバランス・明るさ・息の成分・高さと音量の揺れを、数値とグラフで見るWebアプリ。Android版のChrome向け（iPhoneでは動作を確かめていない）。

今できること：
- **チューナー**：音の高さと倍音をリアルタイムで表示
- **メトロノーム**：録音中も鳴らせる（マイクに入った音は取り除く）
- **録音**：3回のロングトーンを自動で区切る。音割れと、上限までの余裕を表示（今は真ん中のソだけ）
- **分析**：録音の結果、保存した録音の一覧、WAVの書き出し、倍音の大きさを変えて聴く、吹き方の違いが指標に出るかを調べる検証ラボ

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
| `npm run deploy` | 手元からビルドして Cloudflare にデプロイ（`cf deploy --prebuilt`。普段は使わない。要ログイン） |

## 層の構成
`src/` は内側から `domain` → `application` → `infrastructure`・`presentation`。組み立ては `src/composition/root.ts` だけで行う。
依存は外側から内側の一方向に限り、違反はビルドで失敗する（[08-architecture.md](docs/spec/08-architecture.md)）。

## マイクの確認
マイクはHTTPSか `localhost` でしか使えない。実機ではデプロイした公開URLで確かめる。

## デプロイ
GitHub Actions（`.github/workflows/ci.yml`）が、テストで確かめたファイルをそのまま Cloudflare に送る。Cloudflare 側でビルドし直さない。

1. `test` ジョブ：lint・型検査・ビルド・単体テスト・E2E。E2E はビルドし直さず、直前のビルド成果物（`.cloudflare/output`）を配信して確かめる。前後でハッシュが変わらないことも確かめ、成果物を保存する
2. `deploy` ジョブ（`main` への push のときだけ）：保存した成果物を受け取り、ハッシュがテスト時と同じか確かめてから `cf deploy --prebuilt` で送る

3. `preview` ジョブ（`claude/**` への push のときだけ）：同じ成果物を、公開せずに試し用のURLへ送る。URLは公開中のアプリのURLの先頭に `<ブランチ名の / を - にしたもの>-` を付けたもの（ログは誰でも見られるので、URLは出さず名前だけを出す）。公開中のアプリとは録音の保存場所が分かれる

### 最初の設定（PCで一度だけ）
- Cloudflare：Workers & Pages → `sax-timbre` → 設定 → ビルド で、Git リポジトリとの連携を外す（Workers Builds を止める。止めないと Cloudflare 側でもビルド・デプロイされる）
- Cloudflare：My Profile → API Tokens で「Edit Cloudflare Workers」のテンプレートからトークンを作る（対象のアカウントだけに絞る）
- GitHub：Settings → Environments で `production` を作り、シークレット `CLOUDFLARE_API_TOKEN`（上のトークン）と `CLOUDFLARE_ACCOUNT_ID`（ダッシュボードの右側に出るアカウントID）を登録する
- GitHub：`main` のブランチ保護で、CI（lint・型検査・単体・ビルド・E2E）が緑のプルリクエストだけを受け付ける

手元からは `npm run deploy`（ビルドして `cf deploy --prebuilt`）でも出せる。
