# サックス音色解析アプリ 開発仕様書

元になったMVP仕様書（2026-12-17 @kazuki）を、実装に入れる粒度まで具体化したもの。
元仕様の数値・要件番号（F-xx、E-xx）はそのまま引き継ぐ。元仕様に書かれていない点は、
本書で **【提案】** として初期値を決め、[11-decisions.md](11-decisions.md) にまとめて確認を求める。

| ファイル | 内容 |
|---|---|
| [01-overview.md](01-overview.md) | 目的、範囲、前提、用語 |
| [02-requirements.md](02-requirements.md) | 機能要件、非機能要件、リリース区分、要件とテストの対応表 |
| [03-screens.md](03-screens.md) | 画面、状態遷移、表示文言 |
| [04-audio-pipeline.md](04-audio-pipeline.md) | 収録、マイク設定、音割れ、区切り、チューナー、リアルタイム倍音 |
| [05-analysis.md](05-analysis.md) | 指標の計算方法（数式、パラメータ） |
| [06-comparison-feedback.md](06-comparison-feedback.md) | 比較、お手本、目標値、フィードバックの判定規則 |
| [07-data.md](07-data.md) | データモデル、IndexedDB、書き出し形式 |
| [08-architecture.md](08-architecture.md) | 層構成、ディレクトリ、ポート、依存ルール、配信 |
| [09-testing.md](09-testing.md) | TDDの進め方、単体・結合・E2E、合成音源 |
| [10-plan.md](10-plan.md) | マイルストーン、作業順、指標の検証、受け入れ基準 |
| [11-decisions.md](11-decisions.md) | 決定事項、未決事項と提案、元仕様の曖昧な点 |
| [12-lab.md](12-lab.md) | 検証ラボ（ブラウザ上での指標の試行錯誤） |
| [13-listen.md](13-listen.md) | 倍音を変えて聴く（録音の加工と合成） |
| [14-metronome.md](14-metronome.md) | メトロノーム |
| [15-longtone.md](15-longtone.md) | ロングトーン用の画面 |

図（ユースケース図・システム構成図・ドメインモデル図・オブジェクト図）は [../diagrams/](../diagrams/README.md)。
