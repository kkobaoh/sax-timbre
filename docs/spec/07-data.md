# 7. データ

## 7.1 エンティティ
IDはすべて `crypto.randomUUID()`（infrastructureで生成し、domainには `IdGenerator` ポート経由で渡す）。日時はISO 8601（UTC）。

```ts
type WrittenNote = 'D4' | 'G4' | 'A5';           // 低いレ・真ん中のソ・高いラ（記譜）

type Setting = {
  id: string; name: string;
  mouthpiece: string;
  reed: { brand: string; strength: string; useCount: number };
  ligature: string; memo: string;
  createdAt: string; updatedAt: string;
};

type PlayingStyle = { id: string; name: string; memo: string; createdAt: string };

type MicSettings = {
  requested: { echoCancellation: false; noiseSuppression: false; autoGainControl: false };
  actual: { echoCancellation?: boolean; noiseSuppression?: boolean; autoGainControl?: boolean;
            sampleRate?: number; channelCount?: number; deviceLabel?: string };
  allOff: boolean;
};

type Recording = {
  id: string;
  createdAt: string;
  note: WrittenNote;
  settingId: string | null;
  playingStyleId: string | null;
  performer: 'self' | 'other';                    // 先生などは other
  source: 'mic' | 'builtin' | 'import';           // import はMVP後
  sameCondition: boolean;                         // mic は true、builtin/import は false
  sampleRate: number;
  durationSamples: number;
  audioId: string;                                // audio ストアへの参照
  takes: { start: number; end: number }[];        // 区切り結果（サンプル位置）
  segmentationParams: object;                     // 使った区切りパラメータ
  referencePitchHz: number;
  mic: MicSettings | null;                        // builtin は null
  clipped: { any: boolean; takes: number[] };
  dropouts: number;                               // 検出した途切れの回数
  memo: string;
  appVersion: string;
};

type AudioData = { id: string; sampleRate: number; pcm16: ArrayBuffer };  // モノラル16bit

type ReferenceAssignment = { note: WrittenNote; recordingId: string; assignedAt: string };

type Preferences = {
  lastNote: WrittenNote; lastSettingId: string | null; lastPlayingStyleId: string | null;
  referencePitchHz: number;                       // 初期値 442
  showRealtimeHarmonics: boolean;
  enabledNotes: WrittenNote[];                    // 初期値 ['G4']
  targetFactor: number;                           // 初期値 0.9
  labParams: { analysis: AnalysisParams; segmentation: SegmentationParams } | null;  // 検証ラボで試している値
  labAssignment: { note: WrittenNote; a: string; b: string; control: string } | null; // 吹き方IDの割り当て
  metronome: { bpm: number; beatsPerBar: number; volume: number; soundWhileRecording: boolean }; // 初期値 60・4・0.6・false（14-metronome.md）
  guideSeen: boolean;                             // 初回の使い方の案内を閉じたか。初期値 false（03 §3.6）
  theme: 'system' | 'light' | 'dark';             // 画面の色。初期値 'system'（03 §3.1.1）
};
```

```ts
// ロングトーン用の画面の1回分（15-longtone.md）
type LongToneSession = {
  id: string;
  startedAt: string;                              // ISO 8601
  startMidi: number;                              // 始めの音（実音のMIDI番号）
  bpm: number;
  referencePitchHz: number;
  sampleRate: number;
  mic: MicSettings;
  breaths: {
    audioId: string;                              // audio ストアへの参照（息の部分だけ）
    durationSamples: number;
    edited: boolean;                              // 分け方を手で直した
    notes: LongToneNote[];
  }[];
  dropouts: number;
  analysisVersion: number;                        // LONGTONE_VERSION
  appVersion: string;
};
type LongToneNote = {
  start: number; end: number;                     // ひと息の中のサンプル位置
  steady: { start: number; end: number };         // 変わり目を除いた所
  targetMidi: number | null;                      // いちばん近い半音（実音）
  offsetCents: number | null; sdCents: number | null;
  clipped: boolean;
  levelSdDb: number | null; harmonicsDb: number[] | null;  // 割れた音では null
};
```
`AnalysisResult` は [05 §5.7](05-analysis.md)。

- 録音を保存すると、セッティングのリード使用回数を自動では増やさない（手動で編集）【提案】
- 録音の削除時は、音声・解析結果・お手本の指定もまとめて削除する（1トランザクション）

## 7.2 IndexedDB
DB名 `sax-timbre`、版 2（版2：`longtones` を追加。ほかのストアは変えない）。

| ストア | keyPath | インデックス |
|---|---|---|
| `settings` | `id` | — |
| `playingStyles` | `id` | — |
| `recordings` | `id` | `note`, `createdAt`, `[note, createdAt]` |
| `audio` | `id` | — |
| `analyses` | `recordingId` | `analysisVersion` |
| `references` | `note` | — |
| `prefs` | 固定キー `'prefs'` | — |
| `longtones` | `id` | `startedAt` |

- 別のタブで古い版を開いたままだと、移行が待たされる。読み込みが長いときは、ほかのタブを閉じるよう画面に出す

- 起動時に `navigator.storage.persist()` を要求し、結果を設定シートに表示
- 起動時、`analysisVersion` が現在の版より古い解析結果は、Workerでバックグラウンド再計算する（画面には「再計算中」）
- スキーマ変更は `onupgradeneeded` の移行関数で行い、版ごとに結合テストを書く
- 内蔵音は IndexedDB に保存せず、起動時に `public/reference/*.wav` を読み、固定ID `builtin:G4` の録音として扱う

## 7.3 容量の目安
16bit・48 kHzで 96 KB/秒。3テイク＋間で約20秒なら約1.9 MB、上限60秒で約5.8 MB。
（元仕様の「1音×3回で約1.4 MB」はテイク部分のみの値。区切りのやり直しのため全体を保存する）

## 7.4 書き出し
### 1件のWAV（F-04）
- RIFF/WAVE、PCM 16bit、モノラル、録音時のサンプルレート
- ファイル名 `sax_<記譜音>_<yyyyMMdd-HHmmss>.wav`（端末のローカル時刻）
- `<a download>` と Blob URL で保存

### ロングトーンの1回分（F-42）
[15 §15.2](15-longtone.md) を参照。

### 全データ（F-11、MVP後）【案。D7は保留】
MVPでは作らない。F-13（復元）と合わせて作るときの案として残す。
1つのZIP（`sax-timbre-export_<yyyyMMdd-HHmmss>.zip`、圧縮は `fflate`）：
```
manifest.json   { schemaVersion: 1, exportedAt, appVersion, analysisVersion,
                  counts: { recordings, audio, settings, playingStyles, analyses } }
data.json       { settings[], playingStyles[], recordings[], analyses[], references[], prefs }
audio/<recordingId>.wav
```
- 内蔵音は含めない
- `counts.recordings` = `audio/` のWAV数 = `data.json` の `recordings.length`（E-09で確認）
- F-13（復元）でそのまま読み込めるよう、IDと参照関係を保ったまま出す
