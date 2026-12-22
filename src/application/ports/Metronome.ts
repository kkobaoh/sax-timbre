import type { ClickSound } from '../../domain/metronome/click.ts';
import type { Beat, MetronomeSettings } from '../../domain/metronome/metronome.ts';
import type { Unsubscribe } from './Microphone.ts';

/** メトロノームの音（14-metronome.md）。拍の時刻は domain の BeatClock で決める */
export interface Metronome {
  /** 鳴らし始める（ボタンを押した処理の中で呼ぶ。音の出力の許可のため） */
  start(settings: MetronomeSettings): Promise<void>;
  stop(): void;
  /** 鳴らしている途中で設定を変える */
  update(settings: MetronomeSettings): void;
  /** 音だけ止める（拍は数え続ける）。収録中に使う */
  setMuted(muted: boolean): void;
  /** 音の種類を変える（次に予約する拍から） */
  setSound(sound: ClickSound): void;
  /** 今、音が出ているか（マイクの音声からの除去に使う） */
  isAudible(): boolean;
  /** 拍の音が聞こえる時刻に呼ばれる（表示用） */
  onBeat(cb: (beat: Beat) => void): Unsubscribe;
}
