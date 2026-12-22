/** メトロノーム（14-metronome.md）：拍の時刻とタップの計算。時計（秒）は外から渡す */

export const TEMPO_RANGE = { min: 30, max: 240 } as const;
/** 拍子：1 は「なし」（強拍を入れない） */
export const BEATS_PER_BAR_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

export type MetronomeSettings = {
  bpm: number;
  beatsPerBar: number;
  /** 0〜1 */
  volume: number;
  /** 収録中も音を鳴らす */
  soundWhileRecording: boolean;
};

export const DEFAULT_METRONOME: MetronomeSettings = { bpm: 60, beatsPerBar: 4, volume: 0.6, soundWhileRecording: false };

export function clampTempo(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_METRONOME.bpm;
  return Math.min(TEMPO_RANGE.max, Math.max(TEMPO_RANGE.min, Math.round(bpm)));
}

/** 保存されていた値を正しい範囲にそろえる */
export function normalizeMetronome(m: Partial<MetronomeSettings> | undefined): MetronomeSettings {
  const v = { ...DEFAULT_METRONOME, ...(m ?? {}) };
  return {
    bpm: clampTempo(v.bpm),
    beatsPerBar: (BEATS_PER_BAR_OPTIONS as readonly number[]).includes(v.beatsPerBar) ? v.beatsPerBar : DEFAULT_METRONOME.beatsPerBar,
    volume: Number.isFinite(v.volume) ? Math.min(1, Math.max(0, v.volume)) : DEFAULT_METRONOME.volume,
    soundWhileRecording: v.soundWhileRecording === true,
  };
}

export type Beat = {
  /** 鳴らし始めてからの拍の番号（0から） */
  index: number;
  /** 小節の中の位置（0から）。拍子「なし」なら常に0 */
  beatInBar: number;
  /** 強拍（小節の頭）。拍子「なし」なら常に false */
  accent: boolean;
  /** 鳴らす時刻（秒） */
  time: number;
};

/**
 * 拍の並び。拍 n の時刻 = 基準時刻 + (n − 基準の拍) × 60 / テンポ。
 * テンポを変えたら、まだ予約していない次の拍を基準にして数え直す（14 §14.3）
 */
export class BeatClock {
  private anchorTime: number;
  private anchorIndex = 0;
  private bpm: number;
  private beatsPerBar: number;
  /** 次に返す拍の番号 */
  private next = 0;
  /** 小節を数え始めた拍の番号 */
  private barStart = 0;

  constructor(startTime: number, bpm: number, beatsPerBar: number) {
    this.anchorTime = startTime;
    this.bpm = clampTempo(bpm);
    this.beatsPerBar = beatsPerBar;
  }

  private timeOf(index: number): number {
    return this.anchorTime + ((index - this.anchorIndex) * 60) / this.bpm;
  }

  /** until（秒）より前に鳴らす、まだ返していない拍 */
  beatsUntil(until: number): Beat[] {
    const out: Beat[] = [];
    for (let t = this.timeOf(this.next); t < until; t = this.timeOf(this.next)) {
      const inBar = this.beatsPerBar > 1 ? (this.next - this.barStart) % this.beatsPerBar : 0;
      out.push({ index: this.next, beatInBar: inBar, accent: this.beatsPerBar > 1 && inBar === 0, time: t });
      this.next++;
    }
    return out;
  }

  /** テンポを変える。すでに返した拍はそのまま、次の拍は「最後の拍 + 新しい間隔」 */
  setTempo(bpm: number): void {
    const b = clampTempo(bpm);
    if (b === this.bpm) return;
    const lastTime = this.timeOf(this.next - 1);
    this.anchorIndex = this.next;
    this.anchorTime = this.next === 0 ? this.anchorTime : lastTime + 60 / b;
    this.bpm = b;
  }

  /** 拍子を変える。次の拍を小節の頭として数え直す（拍の番号と時刻は変えない） */
  setBeatsPerBar(n: number): void {
    if (n === this.beatsPerBar) return;
    this.beatsPerBar = n;
    this.barStart = this.next;
  }
}

/** タップの間隔からテンポ（14 §14.4） */
export const TAP_RESET_SECONDS = 2;
const TAP_KEEP = 5;

export class TapTempo {
  private taps: number[] = [];

  /** 押した時刻（秒）を入れ、決まったテンポを返す。2回目までは null */
  tap(time: number): number | null {
    const last = this.taps.at(-1);
    if (last !== undefined && time - last > TAP_RESET_SECONDS) this.taps = [];
    this.taps.push(time);
    if (this.taps.length > TAP_KEEP) this.taps.shift();
    if (this.taps.length < 2) return null;
    const span = this.taps.at(-1)! - this.taps[0]!;
    return clampTempo((60 * (this.taps.length - 1)) / span);
  }
}
