import { useCallback, useEffect, useRef, useState } from 'react';
import type { Metronome } from '../../application/ports/Metronome.ts';
import type { ClickSound } from '../../domain/metronome/click.ts';
import { TapTempo, type Beat, type MetronomeSettings } from '../../domain/metronome/metronome.ts';

export type MetronomeState = {
  running: boolean;
  /** 最後に鳴った拍（表示用） */
  beat: Beat | null;
  /** 鳴らし始めてから鳴った拍の数 */
  count: number;
  /** 収録中で音を止めている */
  muted: boolean;
  /** 今の音の種類。マイクの音を使う場面では、取り除ける音にする */
  sound: ClickSound;
  settings: MetronomeSettings;
  toggle: () => Promise<void>;
  stop: () => void;
  tap: () => void;
  change: (patch: Partial<MetronomeSettings>) => void;
};

/** メトロノーム（14-metronome.md）。画面を切り替えても鳴り続けるよう、App で1つだけ持つ */
export function useMetronome(metronome: Metronome, settings: MetronomeSettings, save: (s: MetronomeSettings) => void, capturing: boolean, micInUse: boolean): MetronomeState {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState<Beat | null>(null);
  const [count, setCount] = useState(0);
  const sound: ClickSound = micInUse ? 'shaker' : 'wood';
  const muted = capturing && !settings.soundWhileRecording;

  useEffect(
    () =>
      metronome.onBeat((b) => {
        setBeat(b);
        setCount((c) => c + 1);
      }),
    [metronome],
  );
  useEffect(() => {
    if (running) metronome.update(settings);
  }, [metronome, settings, running]);
  useEffect(() => {
    metronome.setMuted(muted);
  }, [metronome, muted]);
  useEffect(() => {
    metronome.setSound(sound);
  }, [metronome, sound]);
  useEffect(() => () => metronome.stop(), [metronome]);

  const stop = useCallback(() => {
    metronome.stop();
    setRunning(false);
    setBeat(null);
  }, [metronome]);

  const toggle = useCallback(async () => {
    if (running) return stop();
    setRunning(true);
    setCount(0);
    setBeat(null);
    metronome.setMuted(muted);
    await metronome.start(settings);
  }, [running, stop, metronome, muted, settings]);

  const tapper = useRef<TapTempo | null>(null);
  const tap = useCallback(() => {
    tapper.current ??= new TapTempo();
    const bpm = tapper.current.tap(performance.now() / 1000);
    if (bpm !== null) save({ ...settings, bpm });
  }, [save, settings]);

  const change = useCallback((patch: Partial<MetronomeSettings>) => save({ ...settings, ...patch }), [save, settings]);

  return { running, beat, count, muted, sound, settings, toggle, stop, tap, change };
}
