# ドメインモデル図

ドメイン（音色と録音のルール）の概念と関係。属性は主要なものだけを書く。型の詳細は [07-data.md](../spec/07-data.md) と [05-analysis.md](../spec/05-analysis.md)。

## 1. 全体
```mermaid
classDiagram
  direction LR

  class Recording {
    <<集約ルート>>
    id
    createdAt
    performer : self | other
    source : mic | builtin | import
    sameCondition : boolean
    sampleRate
    clipped
    dropouts
  }
  class Take {
    <<値>>
    index
    start : サンプル位置
    end : サンプル位置
    steadySegment()
  }
  class AudioData {
    <<エンティティ>>
    id
    sampleRate
    pcm16
  }
  class MicSettings {
    <<値>>
    requested
    actual
    allOff : boolean
  }
  class WrittenNote {
    <<値>>
    D4 | G4 | A5
    concertMidi()
    targetHz(referencePitch)
  }
  class ReferencePitch {
    <<値>>
    hz : 438〜445
  }
  class Setting {
    <<エンティティ>>
    id
    name
    mouthpiece
    ligature
    memo
  }
  class Reed {
    <<値>>
    brand
    strength
    useCount
  }
  class PlayingStyle {
    <<エンティティ>>
    id
    name
    memo
  }
  class AnalysisResult {
    <<エンティティ>>
    recordingId
    analysisVersion
    computedAt
  }
  class TakeMetrics {
    <<値>>
    f0Hz
    harmonicsDb[15]
    brightness
    hnrDb
    pitchOffsetCents
    pitchSdCents
    levelSdDb
    meanLevelDbfs
    wrongNote
    excluded
  }
  class MetricsSummary {
    <<値>>
    各指標の Stat
  }
  class Stat {
    <<値>>
    mean
    sd : number | null
  }
  class ReferenceAssignment {
    <<エンティティ>>
    note
    assignedAt
  }

  Recording "1" *-- "0..*" Take : 区切り
  Recording "1" --> "1" AudioData : 音声
  Recording "1" *-- "0..1" MicSettings : builtinはなし
  Recording "*" --> "1" WrittenNote : 音
  Recording "*" --> "1" ReferencePitch : 録音時の基準ピッチ
  Recording "*" --> "0..1" Setting
  Recording "*" --> "0..1" PlayingStyle
  Setting "1" *-- "1" Reed
  AnalysisResult "0..1" --> "1" Recording : 解析対象
  AnalysisResult "1" *-- "0..*" TakeMetrics : テイクごと
  AnalysisResult "1" *-- "1" MetricsSummary : 平均とばらつき
  MetricsSummary "1" *-- "*" Stat
  TakeMetrics "1" --> "1" Take
  ReferenceAssignment "0..1" --> "1" WrittenNote : 音ごとに1つ
  ReferenceAssignment "*" --> "1" Recording : お手本
```

## 2. 比較・フィードバック（計算で作られ、保存しない）
```mermaid
classDiagram
  direction LR

  class Comparison {
    <<値>>
    mine : AnalysisResult
    target : AnalysisResult
    targetKind : reference | previous | chosen | builtin
    sameCondition : boolean
    levelWarning : 平均音量の差 ≥ 3 dB
  }
  class MetricDifference {
    <<値>>
    metric
    diff : 自分 − 比較対象
    spread : ばらつき s
    z : |diff| / s
    verdict : 差あり | 差は不明 | 参考値
  }
  class StabilityTarget {
    <<値>>
    note
    metric : pitchSd | levelSd
    value : 中央値 × 0.9
    sampleCount : 10
    isAchieved(stat)
  }
  class Feedback {
    <<値>>
    kind : ピッチの揺れ | 音量の揺れ | 息の成分 | 明るさ | なし
    reason : 目標値超え | 比較対象との差
    message
    suggestion
  }
  class InstrumentAdvice {
    <<値>>
    direction : 抜く | 差し込む
    message
  }
  class PreviousComparison {
    <<値>>
    previous : AnalysisResult
    offsetChange
    sdChange
    verdict : 変化あり | 変化は不明
  }
  class BestCandidate {
    <<値>>
    recordingId
    pitchSdMean
  }
  class AnalysisResult
  class Recording

  Comparison "1" *-- "*" MetricDifference
  Comparison --> AnalysisResult : mine
  Comparison --> AnalysisResult : target
  Feedback ..> Comparison : 差から選ぶ
  Feedback ..> StabilityTarget : 超えていれば最優先
  InstrumentAdvice ..> AnalysisResult : 3回とも同じ向きに±10セント超
  PreviousComparison --> AnalysisResult : previous
  BestCandidate --> Recording
  StabilityTarget ..> AnalysisResult : 直近10件の自分の録音
```

## 3. 収録と実時間処理（domainのうち状態を持つもの）
```mermaid
classDiagram
  direction LR

  class Segmenter {
    <<状態を持つ純粋なクラス>>
    params : SegmentationParams
    backgroundDb
    push(samples) SegmentEvent[]
    takes() Take[]
  }
  class SegmentationParams {
    <<値>>
    frameMs : 10
    thresholdDb : 背景音 + 20
    onsetHoldSec : 0.1
    offsetHoldSec : 0.3
    minTakeSec : 3
    targetTakes : 3
  }
  class SegmentEvent {
    <<値>>
    type : takeStarted | takeEnded | takeRejected | completed
    take
  }
  class TunerReading {
    <<値>>
    hz
    nearestConcertMidi
    writtenName
    concertName
    cents
    label : 合っている | もう少し | 高い | 低い
  }
  class RealtimeHarmonics {
    <<値>>
    harmonicsDb[15]
  }
  class AnalysisParams {
    <<値>>
    ANALYSIS_VERSION
    fftSize : 8192
    hop : 2048
    bandHalfWidth : 0.2 × f0
    noiseBand : 0.5〜15.5 × f0
    yinRange : 100〜1000 Hz
    steadyTrim : 先頭0.5秒・末尾0.3秒
  }
  class Take

  Segmenter *-- SegmentationParams
  Segmenter ..> SegmentEvent : 返す
  SegmentEvent --> Take
  TunerReading ..> ReferencePitch
  RealtimeHarmonics ..> TunerReading : 基音を使う
  AnalysisParams ..> TakeMetrics : 計算条件
  class ReferencePitch
  class TakeMetrics
```

## 4. 検証ラボ（計算で作られ、保存しない）
```mermaid
classDiagram
  direction LR

  class LabParams {
    <<値>>
    analysis : AnalysisParams
    segmentation : SegmentationParams
    validate()
    toJson()
    fromJson()
  }
  class ConditionAssignment {
    <<値>>
    note
    a : 吹き方ID
    b : 吹き方ID
    control : 吹き方ID
  }
  class LabRun {
    <<値>>
    params : LabParams
    takeValues
  }
  class ConditionDayStats {
    <<値>>
    day : ローカル日付
    condition : A | B | 対照
    n : テイク数
    mean
    sd
  }
  class DayVerdict {
    <<値>>
    day
    delta : Aの平均 − Bの平均
    spread : s
    controlDelta : Aの平均 − 対照の平均
    large : |delta| > 2s
    controlSimilar : |controlDelta| ≥ 0.5|delta|
  }
  class MetricAdoption {
    <<値>>
    metric
    verdict : 採用 | 不採用 | 判定に2日分が必要
    reason
    changedFromDefault : boolean
  }
  class AnalysisParams
  class SegmentationParams
  class Recording

  LabParams *-- AnalysisParams
  LabParams *-- SegmentationParams
  LabRun --> LabParams
  LabRun ..> Recording : 保存済み音声から再計算
  LabRun ..> ConditionAssignment
  LabRun "1" *-- "*" ConditionDayStats
  MetricAdoption "1" *-- "1..*" DayVerdict
  DayVerdict ..> ConditionDayStats
```

## 5. 不変条件（ドメインのルール）
| ルール | 守る場所 |
|---|---|
| 比較できるのは同じ音（記譜音）どうしだけ | `Comparison` の生成時に検査 |
| お手本は音ごとに1つ | `ReferenceAssignment` のキーが音 |
| `source` が builtin・import なら `sameCondition = false` | `Recording` の生成時 |
| 録音条件が違う相手との倍音・明るさ・息の成分の差は「参考値」で、助言に使わない | `MetricDifference`、`Feedback` |
| ばらつき未満の差は「差は不明」で、助言を出さない | `MetricDifference` |
| 次に直す点は最大1つ | `Feedback` の選択関数 |
| 目標値は自分のマイク録音が10件たまるまで出さない | `StabilityTarget` の生成時 |
| ベスト候補・目標値の対象は `performer = self` かつ `source = mic` | 対応する関数 |
| 解析結果は `analysisVersion` が現在と同じときだけ有効 | `AnalysisResult` の利用時 |
| 3秒未満のテイクは数えない（内蔵音を除く） | `Segmenter` |
| 検証ラボの再計算は保存済みの解析結果を変えない | `LabRun` はメモリのみ |
| 採用は2日とも差が2sを超えて同じ向き、かつ対照で同程度の差が出ていないときだけ | `MetricAdoption` |
