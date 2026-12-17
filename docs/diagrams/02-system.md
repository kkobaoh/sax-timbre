# システム構成図

録音・解析・保存はすべてスマホ内で行う。Cloudflareは画面のファイルを配信するだけで、録音データは外部に送らない。

## 1. 配置図（どこで何が動くか）
```mermaid
flowchart TB
  subgraph dev["開発者のPC"]
    repoLocal["ソースコード"]
    convert["内蔵音の変換<br/>AIFF → モノラルWAV"]
  end

  subgraph github["GitHub"]
    repo["リポジトリ<br/>kkobaoh/sax-timbre"]
    ci["GitHub Actions<br/>lint → typecheck → 単体 → build → E2E"]
  end

  subgraph cf["Cloudflare"]
    assets["Workers Static Assets<br/>HTML・JS・CSS・manifest・内蔵音WAV<br/>（HTTPS配信のみ）"]
  end

  subgraph phone["Androidスマホ"]
    micHW["マイク"]
    subgraph chrome["Chrome（PWA）"]
      app["アプリ本体"]
      idb[("IndexedDB<br/>録音・音声・解析結果・設定")]
    end
    dl["ダウンロードフォルダ<br/>1件のWAV"]
  end

  iowa["アイオワ大学<br/>Musical Instrument Samples"]

  iowa -- "AIFFを手動で取得" --> convert
  convert --> repoLocal
  repoLocal -- "push" --> repo
  repo --> ci
  ci -- "全テスト成功時に wrangler deploy" --> assets
  assets -- "画面ファイルの取得のみ" --> app
  micHW -- "音声" --> app
  app <--> idb
  app -- "書き出し" --> dl
  dl -. "必要なときだけPCで確認" .-> repoLocal
```
- スマホからの外部通信は、Cloudflareから画面ファイルを取ることだけ（CSP `connect-src 'self'`）
- 指標の検証はスマホのブラウザ上の検証ラボで行う。PCでの解析はしない（WAVの書き出しは、アプリの計算に疑問が出たときの確認用）
- アクセス制限（Cloudflare Access）を付けるかは未決（[U2](../spec/11-decisions.md)）

## 2. ブラウザ内のスレッド構成とデータの流れ
```mermaid
flowchart LR
  mic["マイク<br/>getUserMedia<br/>自動補正3種オフを要求"]

  subgraph audioThread["オーディオスレッド"]
    worklet["AudioWorklet 'capture'<br/>4096点ごとに通し番号・ピーク・RMS"]
  end

  subgraph mainThread["メインスレッド"]
    ui["React画面<br/>録音・結果・履歴"]
    uc["ユースケース<br/>（application）"]
    buf["収録バッファ<br/>Float32チャンク列（正本）"]
    seg["Segmenter<br/>（domain）"]
    meter["音量メーター・音割れ判定"]
  end

  subgraph worker["Web Worker（解析）"]
    tuner["チューナー<br/>YIN・直近5回の中央値"]
    rt["リアルタイム倍音<br/>FFT 8192点・直近3回平均"]
    ana["指標の計算<br/>（domainの純粋関数）<br/>パラメータを外から受け取る"]
  end

  idb[("IndexedDB")]

  mic --> worklet
  worklet -- "チャンク（transfer）" --> buf
  worklet -- "ピーク・RMS" --> meter
  worklet -- "MessagePort<br/>遅れたら古いものを捨てる" --> tuner
  tuner -- "基音" --> rt
  buf --> seg
  seg -- "テイクの開始・終了" --> uc
  tuner -- "音名・ずれ" --> ui
  rt -- "倍音の棒" --> ui
  meter --> ui
  uc -- "収録終了後：音声と区切り" --> ana
  ana -- "解析結果" --> uc
  lab["検証ラボ<br/>試しているパラメータ"] -- "保存済み音声＋パラメータ" --> ana
  ana -- "再計算の結果（保存しない）" --> lab
  idb -- "保存済み音声" --> lab
  uc <--> idb
  uc --> ui
```
- 録音の正本はメインスレッドの収録バッファ。Workerの表示処理が遅れても録音は欠けない
- 区切りは全サンプルを使うためメインスレッドで行う。表示用の処理は間引いてよい

## 3. 層の構成（クリーンアーキテクチャ）
```mermaid
flowchart TB
  subgraph presentation["presentation"]
    screens["画面<br/>RecordScreen・ResultScreen・HistoryScreen・LabScreen"]
    vm["ViewModel<br/>表示用の変換"]
  end
  subgraph infrastructure["infrastructure"]
    webMic["WebMicrophone<br/>capture.worklet"]
    workerAn["WorkerAnalyzer<br/>analysis.worker"]
    repoImpl["Idb*Repository"]
    exporter["DownloadExporter<br/>wav・zip"]
    sys["SystemClock・CryptoIdGenerator<br/>WebAudioPlayer"]
  end
  subgraph application["application"]
    usecases["ユースケース<br/>captureTakes・analyzeRecording・saveRecording<br/>compareRecordings・runLabAnalysis ほか"]
    ports["ポート（インターフェース）<br/>Microphone・Analyzer・RealtimeAnalyzer<br/>RecordingRepository・FileExporter・Clock ほか"]
  end
  subgraph domain["domain"]
    music["music<br/>音名・目標周波数"]
    dsp["dsp<br/>FFT・窓・YIN"]
    metrics["metrics<br/>倍音・明るさ・息の成分・安定性"]
    segm["segmentation"]
    comp["comparison<br/>比較・フィードバック・目標値・ベスト候補"]
    valid["validation<br/>採用判定"]
    model["model<br/>エンティティと値"]
  end
  root["composition root<br/>src/composition/root.ts"]

  screens --> vm
  screens --> usecases
  vm --> model
  usecases --> ports
  usecases --> comp & segm & model & valid
  valid --> metrics
  webMic -. "実装" .-> ports
  workerAn -. "実装" .-> ports
  repoImpl -. "実装" .-> ports
  exporter -. "実装" .-> ports
  sys -. "実装" .-> ports
  workerAn --> metrics & dsp
  comp --> metrics
  metrics --> dsp & music
  root --> infrastructure & application & presentation
```
- 矢印は依存の向き。外側から内側の一方向のみ
- domain と application では React とブラウザAPIを読み込めない（層ごとの tsconfig、dependency-cruiser、ESLintで検出しビルドを止める）
- 組み立ては composition root の1か所だけ
