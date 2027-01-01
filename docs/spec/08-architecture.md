# 8. アーキテクチャ

## 8.1 技術構成
| 役割 | 技術 |
|---|---|
| 画面 | React、TypeScript（strict）、Vite |
| 収録 | AudioWorklet |
| 解析 | Web Worker（Comlinkは使わず、型付きメッセージで自作） |
| 保存 | IndexedDB（`idb` ラッパー） |
| 書き出し | 1件のWAVは自作（wav.ts）。全データのZIP（`fflate`）はMVP後 |
| テスト | Vitest（単体・ユースケース）、Playwright（結合・E2E） |
| 静的チェック | ESLint、dependency-cruiser、層ごとの tsconfig |
| 配信 | Cloudflare Workers Static Assets、Cloudflare Viteプラグイン（v2）、Cloudflare CLI（`cf`） |
| CI | GitHub Actions（lint → typecheck → unit → build → e2e） |

ライブラリのバージョンは導入時の最新安定版に固定する（package-lock をコミット）。

## 8.2 層と依存
内側から domain → application → infrastructure → presentation。依存は外側から内側の一方向のみ。

| 層 | 置くもの | 禁止 |
|---|---|---|
| domain | 音と高さの計算、FFT・窓・YIN、指標、区切り、比較、フィードバック、目標値、エンティティ型 | 他層、React、ブラウザAPI、DOM型 |
| application | ユースケース、ポートのインターフェース | infrastructure、presentation、React、ブラウザAPI |
| infrastructure | ポートの実装（マイク、ワークレット、Worker、IndexedDB、書き出し、再生、時計、ID） | presentation |
| presentation | Reactの画面、表示用の変換（ViewModel） | infrastructure の直接利用（composition root 経由のみ） |

- 組み立ては `src/main.tsx` から呼ぶ `src/composition/root.ts` の1か所
- Worker のエントリ（infrastructure）は domain の関数を直接呼んでよい

### 違反の検出（ビルドを失敗させる）
1. **層ごとの tsconfig**：`tsconfig.domain.json`・`tsconfig.application.json` は `lib: ["ES2022"]`、`types: []`（DOM型なし）。`window` や `AudioContext` を書くと型エラー
2. **dependency-cruiser**：層の依存方向、`react`・`idb`・`fflate` の読み込みを domain/application で禁止
3. **ESLint** `no-restricted-imports`／`no-restricted-globals` で同じ内容を即時に指摘
4. `npm run build` が `lint:arch` と `typecheck` を前提に実行される

## 8.3 ディレクトリ
```
src/
  domain/
    music/          note.ts（音名・記譜/実音変換・目標周波数）, cents.ts
    dsp/            fft.ts, window.ts, yin.ts, rms.ts
    metrics/        harmonics.ts, brightness.ts, hnr.ts, stability.ts, steady.ts, analyze.ts
    segmentation/   segmenter.ts
    comparison/     compare.ts, feedback.ts, target.ts, best.ts, tunerAdvice.ts
    validation/     adoption.ts（検証ラボの集計と採用判定）, paramsRange.ts
    resynthesis/    harmonicEdit.ts（倍音を変えて聴く：録音の加工と合成。13-listen.md）
    model/          recording.ts, setting.ts, analysis.ts, params.ts（ANALYSIS_VERSION）
  application/
    ports/          Microphone.ts, CaptureStream.ts, RealtimeAnalyzer.ts, Analyzer.ts,
                    RecordingRepository.ts, SettingRepository.ts, PreferencesStore.ts,
                    FileExporter.ts, AudioPlayer.ts, Clock.ts, IdGenerator.ts, BuiltinReferenceSource.ts
    usecases/       startListening.ts, captureTakes.ts, analyzeRecording.ts, saveRecording.ts,
                    compareRecordings.ts, assignReference.ts, suggestBest.ts, computeTarget.ts,
                    deleteRecording.ts, exportWav.ts, reanalyzeOutdated.ts, runLabAnalysis.ts
  infrastructure/
    audio/          WebMicrophone.ts, capture.worklet.ts, WebAudioPlayer.ts
    worker/         analysis.worker.ts, WorkerAnalyzer.ts, protocol.ts
    storage/        db.ts（スキーマ・移行）, Idb*Repository.ts
    export/         wav.ts（純粋関数）, zip.ts, DownloadExporter.ts
    system/         SystemClock.ts, CryptoIdGenerator.ts, FetchBuiltinReference.ts
  presentation/
    screens/        RecordScreen, ResultScreen, HistoryScreen, LabScreen
    components/     Tuner, HarmonicBars, LevelMeter, MicStatus, Charts, Sheets...
    viewmodels/     表示用の変換（純粋関数、単体テスト対象）
  composition/root.ts
  main.tsx
public/
  manifest.webmanifest, icons/, reference/iowa-altosax-novib-ff-bb3.wav
scripts/            gen-fixtures.ts（E2E用合成WAV）, convert-builtin.md（変換手順）
tests/
  e2e/              *.spec.ts（E-xx ごと）
  integration/      IndexedDB・ワークレット・Workerの実ブラウザテスト
  fixtures/         生成されたWAV（.gitignore、CIで生成）
cloudflare.config.ts
```

## 8.4 主なポート
```ts
interface Microphone {
  open(): Promise<{ stream: CaptureStream; settings: MicSettings }>;  // 拒否時は MicPermissionDenied
  close(): Promise<void>;
}
interface CaptureStream {          // ワークレットが4096点ごとにチャンクを配る
  readonly sampleRate: number;
  onChunk(cb: (c: { seq: number; frame: number; samples: Float32Array }) => void): Unsubscribe;
  currentFrame(): number;          // チャンクの frame と同じ時間軸（開始・停止の位置を決める）
  flush(): void;                   // 停止時、4096点たまる前でも残りを送らせる
}
interface RealtimeAnalyzer {       // Worker：チューナーと倍音（M1b）
  setReferencePitch(hz: number): void;
  onTuner(cb: (t: TunerReading | null) => void): Unsubscribe;
  onHarmonics(cb: (h: number[] | null) => void): Unsubscribe;
}
interface Analyzer {                                   // Worker（RV）。区切りと解析を Worker でまとめて行う
  analyze(req: AnalyzeRequest, params: { analysis: AnalysisParams; segmentation: SegmentationParams },
          opts?: { signal?: CancelSignal }): Promise<AnalysisResult>;
}
// CancelSignal：AbortSignal をそのまま渡せる最小の形（application 層は DOM の型を使わない）
interface RecordingRepository { save(r, audio, analysis): Promise<void>; list(q): ...; get(id): ...; delete(id): ... }
interface AudioFileExporter { exportWav(fileName: string, samples: Float32Array, sampleRate: number): Promise<void> }
interface AudioPlayer { play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>; stop(): void }
interface Clock { now(): Date }
interface Timer { delay(ms: number): Promise<void> }   // application から setTimeout を直接使わないため
interface IdGenerator { newId(): string }
```
- 音量・音割れの計算と途切れの検出は domain（`audio/level.ts`、`audio/captureBuffer.ts`）。チャンクに音量を持たせず、受け取った側で計算する
- WAVの作成（`infrastructure/export/wav.ts`）は `AudioFileExporter` の実装の中で行う。E2E用の音源もこのエンコーダで作る
- 収録の制御（開始・停止・上限・音量の通知）は application の `Recorder`（`usecases/recorder.ts`）
- リアルタイム解析：ワークレットのチャンクはメインスレッドを経由して Worker（`realtime.worker.ts`）に複製して送る（MessagePort の直結は、必要になったら行う）。Worker は全チャンクをリングバッファに入れ、計算は最新のチャンクだけ行う。基音は Hz で返し、基準ピッチに対する音名とセントは画面側で求める（設定を変えても Worker に知らせなくてよい）
- 吹き終えた後の解析は別の Worker（`analysis.worker.ts`）。リアルタイムの表示を止めないため。最大4つの Worker を並べ（`WorkerAnalyzer`、録音のキーで振り分け）、検証ラボの再計算は `runConcurrently` で並行して流す。Worker はピッチ列を録音のキーとピッチのパラメータごとに覚えておき（最大200件）、ピッチに関係しないパラメータだけ変えた再計算を速くする
- 収録中のテイクの数え上げは `Recorder` が `Segmenter`（domain）で行い、目標の回数で自動停止する。背景音は録音開始直前1秒のフレームのレベル（`preRollFrameDb`）から求め、保存して区切り直しにも使う

ユースケースのテストでは、すべて偽物の実装（`src/application/testing/fakes.ts`）に差し替える。

## 8.5 モジュラーモノリスへの移行
最初は1モジュール。次のどれかに当てはまったら `recording`／`analysis`／`library` に分け、各モジュール内に4層を置く。
デプロイは1つのまま。
- 同じ言葉が場所によって別の意味になった
- ある機能の変更が無関係な機能のコードやテストに繰り返し波及する
- 1つの機能を直すのに全体を読まないと影響範囲がわからない

分割後は他モジュールの公開API（`index.ts`）だけを使う。dependency-cruiser で内部パスへの参照を禁止する。

## 8.6 配信
- `cloudflare.config.ts`：静的アセットのみ。`assets.notFoundHandling = "single-page-application"`（Viteプラグインv2は `wrangler.jsonc` を読まないため、Cloudflare公式の移行コマンドで置き換えた）
- デプロイは GitHub Actions。`main` への push で、E2Eで確かめたビルド成果物をビルドし直さずに `cf deploy --prebuilt` で送る（ハッシュでテスト時と同じことを確かめる）。APIトークンは GitHub の environment `production` のシークレット。Cloudflare の Workers Builds は使わない（2026-12-17 に切り替え）。手元からは `npm run deploy` でも出せる
- 公開の状態（2027-01-01）：本番は `https://sax.kkobaoh.com` だけ。`workers.dev` の本番URLは止め、試し用のURLだけに使う。`cloudflare.config.ts` の `domains`・`workersDev`・`previewUrls` に書き、デプロイのたびに同じ状態にする（省くと初期値になり、止めたURLが戻ることがある）
- ログ：リポジトリが公開なので、デプロイのログは `workers.dev` のURLとメールアドレスを隠して出す
- 試し用のURL：`claude/**` への push では、テストが通った同じビルド成果物を `cf workers versions create --preview-alias` で送る。公開はしない（公開中の版の番号が前後で同じことを確かめる）。URLは `workers.dev` の下にあり、ブランチごとに決まる（形は README）。ログと要約にはURLを出さず、名前だけを出す。公開中のものとオリジンが違うので、録音と設定の保存場所は分かれる。URLは誰でも開ける
- ヘッダ（`public/_headers`）：`Content-Security-Policy: default-src 'self'; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:`、`Permissions-Policy: microphone=(self)`
- HTTPS 必須（マイク）。公開前の実機確認はUSB接続のポート転送で `localhost` として開く（[10-plan.md](10-plan.md) §10.4）
- 本番に出る前に全E2Eが通っていること：デプロイのジョブはテストのジョブが成功したときだけ動く。加えて `main` はブランチ保護でCIが緑のプルリクエストだけを受け付ける
- アクセス制限（Cloudflare Access）は未決事項
