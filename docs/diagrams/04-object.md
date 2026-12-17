# オブジェクト図

ドメインモデル図のクラスが、具体的な1回の練習でどんな値を持つかを示す。

## 表記
Mermaidにはオブジェクト図の記法がないため、クラス図の記法で代用する。
- 箱の見出し「`名前 : クラス`」が1つのオブジェクト（UMLの下線つきの名前に相当）
- 箱の中は属性の実際の値
- 線はリンク（関連の実体）

## 場面
2026年12月20日、真ん中のソ（G4）をセッティング「V16 + 3番」・吹き方Aで3回吹いた。
お手本は内蔵のプロの音（録音条件が違う）。この音の自分の録音は12件たまっていて、目標値が出ている。

- 基準ピッチ442 Hzで、実音B♭3の目標は 440 × 2^(−11/12) × 442/440 ≈ **234.1 Hz**
- 比較対象の録音条件が違うため、明るさ・息の成分の差は「参考値」になり、安定性だけを判定する
- ピッチの揺れは目標値を下回っている（達成）。音量の揺れは目標値0.90 dBを超えている
- そのため、次に直す点は比較対象との差（z=8.75のピッチの揺れ）よりも、**目標値を超えた音量の揺れが優先される**
- ずれは3回とも高めだが10セント以下なので、楽器の調整は出さない

## 図1：録音と解析結果
```mermaid
classDiagram
  direction LR

  class rec1["rec1 : Recording"] {
    id = "rec-2026-12-20-01"
    createdAt = "2026-12-20T10:15:03Z"
    note = G4
    performer = self
    source = mic
    sameCondition = true
    sampleRate = 48000
    durationSamples = 1008000（21.0秒）
    referencePitchHz = 442
    clipped = なし
    dropouts = 0
  }
  class mic1["mic1 : MicSettings"] {
    echoCancellation = false
    noiseSuppression = false
    autoGainControl = false
    allOff = true
  }
  class set1["set1 : Setting"] {
    name = "V16 + 3番"
    mouthpiece = "Vandoren V16 A6"
    ligature = "純正"
  }
  class reed1["reed1 : Reed"] {
    brand = "Vandoren"
    strength = "3"
    useCount = 7
  }
  class styleA["styleA : PlayingStyle"] {
    name = "吹き方A"
    memo = "下唇の巻き込み 浅め"
  }
  class take1["take1 : Take"] {
    index = 0
    start = 98400（2.05秒）
    end = 340800（7.10秒）
  }
  class take2["take2 : Take"] {
    index = 1
    start = 417600（8.70秒）
    end = 662400（13.80秒）
  }
  class take3["take3 : Take"] {
    index = 2
    start = 734400（15.30秒）
    end = 974400（20.30秒）
  }
  class audio1["audio1 : AudioData"] {
    sampleRate = 48000
    pcm16 = 2,016,000バイト
  }
  class res1["res1 : AnalysisResult"] {
    analysisVersion = 1
    computedAt = "2026-12-20T10:15:05Z"
  }
  class tm1["tm1 : TakeMetrics"] {
    f0Hz = 234.7
    brightness = 3.1
    hnrDb = 24.1
    pitchOffsetCents = +4
    pitchSdCents = 6.2
    levelSdDb = 0.8
    meanLevelDbfs = -18.2
    wrongNote = false
  }
  class tm2["tm2 : TakeMetrics"] {
    f0Hz = 234.9
    brightness = 3.3
    hnrDb = 23.5
    pitchOffsetCents = +6
    pitchSdCents = 7.0
    levelSdDb = 1.1
    meanLevelDbfs = -17.9
    wrongNote = false
  }
  class tm3["tm3 : TakeMetrics"] {
    f0Hz = 234.6
    brightness = 3.2
    hnrDb = 24.4
    pitchOffsetCents = +3
    pitchSdCents = 6.6
    levelSdDb = 0.9
    meanLevelDbfs = -18.4
    wrongNote = false
  }
  class sum1["sum1 : MetricsSummary"] {
    brightness = 3.20 ± 0.10
    hnrDb = 24.0 ± 0.46
    pitchOffsetCents = +4.3 ± 1.5
    pitchSdCents = 6.60 ± 0.40
    levelSdDb = 0.93 ± 0.15
    meanLevelDbfs = -18.2 ± 0.25
  }

  rec1 *-- mic1
  rec1 --> set1
  set1 *-- reed1
  rec1 --> styleA
  rec1 --> audio1
  rec1 *-- take1
  rec1 *-- take2
  rec1 *-- take3
  res1 --> rec1
  res1 *-- tm1
  res1 *-- tm2
  res1 *-- tm3
  res1 *-- sum1
  tm1 --> take1
  tm2 --> take2
  tm3 --> take3
```

## 図2：お手本との比較とフィードバック
```mermaid
classDiagram
  direction LR

  class res1["res1 : AnalysisResult"] {
    （図1の解析結果）
  }
  class builtin["builtinG4 : Recording"] {
    id = "builtin:G4"
    note = G4
    performer = other
    source = builtin
    sameCondition = false
    sampleRate = 44100
    mic = null
  }
  class resB["resB : AnalysisResult"] {
    takes = 1
    brightness = 4.1（sd = null）
    hnrDb = 30.2（sd = null）
    pitchSdCents = 3.1（sd = null）
    levelSdDb = 0.40（sd = null）
    meanLevelDbfs = -12.0
  }
  class refG4["refG4 : ReferenceAssignment"] {
    note = G4
    assignedAt = "2026-12-18T09:00:00Z"
  }
  class cmp1["cmp1 : Comparison"] {
    targetKind = reference
    sameCondition = false
    levelWarning = true（差 6.2 dB）
  }
  class dBright["d1 : MetricDifference"] {
    metric = brightness
    diff = -0.90
    verdict = 参考値
  }
  class dHnr["d2 : MetricDifference"] {
    metric = hnrDb
    diff = -6.2
    verdict = 参考値
  }
  class dPitch["d3 : MetricDifference"] {
    metric = pitchSdCents
    diff = +3.50
    spread = 0.40（自分側のsdのみ）
    z = 8.75
    verdict = 差あり
  }
  class dLevel["d4 : MetricDifference"] {
    metric = levelSdDb
    diff = +0.53
    spread = 0.15
    z = 3.5
    verdict = 差あり
  }
  class tgtP["tgtPitch : StabilityTarget"] {
    note = G4
    metric = pitchSdCents
    sampleCount = 10
    中央値 = 7.40
    value = 6.66
    達成 = true（6.60 ≤ 6.66）
  }
  class tgtL["tgtLevel : StabilityTarget"] {
    note = G4
    metric = levelSdDb
    sampleCount = 10
    中央値 = 1.00
    value = 0.90
    達成 = false（0.93 ＞ 0.90）
  }
  class fb1["fb1 : Feedback"] {
    kind = 音量の揺れ
    reason = 目標値超え
    message = "音量が揺れています"
    suggestion = "息の速さを一定に保ってみてください"
  }
  class best1["best1 : BestCandidate"] {
    recordingId = "rec-2026-12-19-03"
    pitchSdMean = 5.1
  }

  refG4 --> builtin
  resB --> builtin
  cmp1 --> res1 : mine
  cmp1 --> resB : target
  cmp1 *-- dBright
  cmp1 *-- dHnr
  cmp1 *-- dPitch
  cmp1 *-- dLevel
  fb1 ..> tgtL : 最優先で採用
  fb1 ..> cmp1 : 候補（今回は不採用）
  tgtP ..> res1
  tgtL ..> res1
```

## 読み取れること
| 項目 | 値 | 根拠となるルール |
|---|---|---|
| 結果画面の警告 | 「平均音量の差が3 dB以上」「比較対象は録音条件が違う（参考値）」 | 06 §6.1 |
| 次に直す点 | 音量が揺れています（目標値超え） | 06 §6.4 の手順1が手順2より優先 |
| 楽器の調整 | 出さない（ずれが +3〜+6 セントで、10セントを超えない） | 06 §6.4 |
| ベスト候補 | 12月19日の録音を提案（お手本は内蔵音で、自分の録音ではないため） | 06 §6.2 |
| 内蔵音との明るさの差 | −0.90（参考値。ffとmfの違いの可能性を注記） | 06 §6.2 |
