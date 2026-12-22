# 5. 解析仕様（指標の計算）

すべて `src/domain` の純粋関数として実装する。入力は `Float32Array`（−1〜1）とサンプルレート `fs`。
パラメータは `AnalysisParams` にまとめ、`ANALYSIS_VERSION`（整数、初期値1）を持つ。
パラメータや計算方法を変えたら版を上げ、保存済みの音声から再計算する。
検証ラボでは `AnalysisParams` をブラウザ上で変えて試せる（F-28）。そこで決めた値をコードの正式な値に反映したときに版を上げる。

## 5.1 解析区間
- 各テイク `[onset, offset)` から、吹き始め **0.5秒** と終わり **0.3秒** を除いた区間を安定区間とする
- 安定区間が 1.0 秒未満のテイクは「解析できません」として平均から除く（区切りの最短3秒なら通常2.2秒以上ある）

## 5.2 倍音バランス・明るさ・息の成分
### フレーム
- FFT 8,192点、ハン窓、2,048点ずつ移動（48 kHzで分解能 `fs/N` ≈ 5.86 Hz）
- フレームごとの基音 `f0` は、フレーム中心時刻のピッチ列（§5.3）から取る。無効なフレームは捨てる
- パワースペクトル `P[k] = |X[k]|²`。ビン `k` の周波数は `k·fs/N`

### 第n倍音のエネルギー（n = 1..15）
```
E_n = Σ P[k]   （k·fs/N ∈ [n·f0 − 0.2·f0, n·f0 + 0.2·f0]）
```
テイクのエネルギーは、有効フレームの `E_n` の平均（エネルギーで平均し、最後にdB化）。

### 倍音バランス（dB）
```
H_n = 10·log10( E_n / Σ_{m=1..15} E_m )     下限 −80 dB
```

### 明るさ（倍音番号の振幅加重平均）
```
a_n = √E_n
B = Σ n·a_n / Σ a_n                          （1〜15の値。大きいほど明るい）
```

### 息の成分（dB）
```
E_band  = Σ P[k]   （k·fs/N ∈ [0.5·f0, 15.5·f0]）
E_harm  = Σ_{n=1..15} E_n
E_noise = max(E_band − E_harm, ε)
HNR = 10·log10(E_harm / E_noise)             （小さいほど息やノイズが多い）
```
フレームごとに `E_band` と `E_harm` を求め、テイク内で平均してから比をとる。
上限 60 dB で切る（ハン窓のサイドローブ漏れでそれ以上は意味がない）。

> 15倍音の上端は f0=523 Hz（高いラ）で約8.1 kHz。44.1/48 kHzのナイキスト周波数内に収まる。

## 5.3 安定性（ピッチ・音量）
### ピッチ列
- YIN、探索100〜1,000 Hz、積分窓 2,048点、移動 `round(0.01·fs)` 点（10 ms）、しきい値0.15、放物線補間
- 1オクターブ下の確かめ：しきい値で選んだ谷の2倍の周期（±8%）の谷が、選んだ谷の0.2倍より深ければ2倍の周期を採る（深さは放物線補間した値で比べる）。基音が第2倍音よりずっと弱い音で、半分の周期の谷がしきい値を下回り1オクターブ上と判定するのを防ぐ。実機の録音（真ん中のソ、基音が −18 dB・第2倍音が −1 dB）で6割のフレームが1オクターブ上になっていた（2026-12-20、ANALYSIS_VERSION 3）。選んだ谷の深さが0.02未満なら確かめない（雑音の少ない高いラで、一部のフレームを1オクターブ下と判定していたため。2026-12-23、ANALYSIS_VERSION 4）。本当に1オクターブ上の音は、2倍の周期の谷も同じくらいの深さなので変わらない
- 非周期性 > 0.2 または RMS < −50 dBFS のフレームは無効
- 安定区間の有効フレーム率が80%未満のテイクは「高さを確定できません」として安定性の平均から除く

### 指標
| 指標 | 定義 |
|---|---|
| ずれ `pitchOffsetCents` | 有効フレームの `1200·log2(f/f_target)` の平均（f_targetは指定音の実音、基準ピッチから計算） |
| ピッチの揺れ `pitchSdCents` | 同じセント値列の標準偏差（n−1） |
| 音量の揺れ `levelSdDb` | 2,048点窓・10 ms移動のRMSをdBFSにした列の標準偏差 |
| 平均音量 `meanLevelDbfs` | 安定区間の `10·log10(mean(x²))` |
| ピーク `peakDbfs` | テイク全体（吹き始めを含む）の `20·log10(max|x|)`。上限までの余裕の記録用で、採用判定の指標ではない（04 §4.3） |
| 基音 `f0Hz` | 有効フレームの中央値 |

## 5.4 録音単位の集計
- スカラー指標（明るさ、HNR、ずれ、揺れ2種、平均音量）と `H_1..H_15` それぞれについて、有効テイクの **平均** と **標準偏差（n−1）** を出す
- テイクが1つ（内蔵音など）なら標準偏差は `null`

## 5.5 表示用の系列（判定には使わない／使う）
| 系列 | 計算 | 用途 |
|---|---|---|
| 音量の形 | テイクごとに onset から offset まで 10 ms ごとのdBFS。onset で時刻をそろえ、テイク間で平均 | 図（判定には各指標を使う） |
| 高さの軌跡 | §5.3 のセント値列（収録全体） | 図 |
| 1周期の波形 | 安定区間の各周期を f0 に基づき128点に再標本化 → RMSを1に正規化 → 既存平均との相互相関で循環シフトをそろえる → 平均 | 図のみ。判定に使わない |

## 5.6 精度目標（RVの合格条件に含める）
合成波形（既知の基音・倍音比・ノイズ量）で：
- ピッチ誤差 ±5セント以内（目標は ±1セント）
- 各倍音の誤差 ±1 dB以内（−40 dB以上の倍音について）
- 3テイク・48 kHz・各5秒の解析が端末で2秒以内（N-02の内訳）

## 5.7 解析結果の型（概要）
```ts
type TakeMetrics = {
  takeIndex: number;
  steady: { start: number; end: number };      // サンプル位置
  f0Hz: number;
  harmonicsDb: number[];                        // 長さ15
  brightness: number;
  hnrDb: number;
  pitchOffsetCents: number;
  pitchSdCents: number;
  levelSdDb: number;
  meanLevelDbfs: number;
  peakDbfs: number;
  wrongNote: boolean;                           // ±50セント以上
  excluded?: 'too-short' | 'pitch-undetermined';
};
type Stat = { mean: number; sd: number | null };
type AnalysisResult = {
  recordingId: string;
  analysisVersion: number;
  takes: TakeMetrics[];
  summary: {
    harmonicsDb: Stat[]; brightness: Stat; hnrDb: Stat;
    pitchOffsetCents: Stat; pitchSdCents: Stat; levelSdDb: Stat; meanLevelDbfs: Stat;
  };
  series: { levelShape: number[]; pitchTrack: (number | null)[]; period: number[] };
  computedAt: string;
};
```
