import { useCallback, useEffect, useRef, useState } from 'react';
import type { OpenedMicrophone } from '../../application/ports/Microphone.ts';
import type { ScreenWakeLock } from '../../application/ports/ScreenWakeLock.ts';
import type { BreathRecorder } from '../../application/usecases/breathRecorder.ts';
import type { LongTonePractice, PracticeContext } from '../../application/usecases/longTonePractice.ts';
import type { LevelReading } from '../../application/usecases/recorder.ts';
import { advanceLive, INITIAL_LIVE } from '../../domain/longtone/liveNotes.ts';
import type { PreviousNote } from '../../domain/longtone/previous.ts';
import { DEFAULT_START_MIDI, type LongToneSession } from '../../domain/model/longtone.ts';
import type { RealtimeState } from './useRecordingSession.ts';

export type LongToneUseCases = {
  createRecorder(mic: OpenedMicrophone): BreathRecorder;
  createPractice(ctx: Omit<PracticeContext, 'startedAt' | 'appVersion'>): LongTonePractice;
  wakeLock: ScreenWakeLock;
};

export type LongToneResult = { session: LongToneSession; previous: Map<number, PreviousNote>; saveFailed: boolean; failedBreaths: number };

export type LongTonePhase = 'closed' | 'setup' | 'practising' | 'finishing' | 'result';

type Input = { mic: OpenedMicrophone | null; realtime: RealtimeState; level: LevelReading | null; bpm: number; a4Hz: number };

/** ロングトーン用の画面の状態（15-longtone.md） */
export function useLongTone(useCases: LongToneUseCases, { mic, realtime, level, bpm, a4Hz }: Input) {
  const [phase, setPhase] = useState<LongTonePhase>('closed');
  const [startMidi, setStartMidi] = useState(DEFAULT_START_MIDI);
  const [live, setLive] = useState(INITIAL_LIVE);
  const [clipSeen, setClipSeen] = useState(false);
  const [result, setResult] = useState<LongToneResult | null>(null);
  const [editing, setEditing] = useState(false);
  const recorderRef = useRef<BreathRecorder | null>(null);
  const practiceRef = useRef<LongTonePractice | null>(null);
  const isOpen = phase !== 'closed';
  const practising = phase === 'practising';

  // 始める前から音を受け取り、背景音の大きさを知っておく
  useEffect(() => {
    if (!isOpen || !mic) return;
    const recorder = useCases.createRecorder(mic);
    recorderRef.current = recorder;
    recorder.onBreath((b) => practiceRef.current?.addBreath(b));
    return () => {
      recorder.dispose();
      recorderRef.current = null;
    };
  }, [useCases, isOpen, mic]);
  useEffect(() => () => useCases.wakeLock.release(), [useCases]);

  // 届いた高さを順に数える
  if (practising && realtime.now > live.t) setLive(advanceLive(live, { t: realtime.now, hz: realtime.hz }, a4Hz));
  if (practising && level?.clipping && !clipSeen) setClipSeen(true);

  const open = useCallback(() => setPhase('setup'), []);
  const close = useCallback(() => {
    practiceRef.current = null;
    setResult(null);
    setPhase('closed');
  }, []);

  const start = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || !mic || recorder.isCapturing) return;
    practiceRef.current = useCases.createPractice({ startMidi, bpm, referencePitchHz: a4Hz, sampleRate: mic.stream.sampleRate, mic: mic.settings });
    recorder.start();
    useCases.wakeLock.acquire();
    setLive({ ...INITIAL_LIVE, t: realtime.now });
    setClipSeen(false);
    setResult(null);
    setPhase('practising');
  }, [useCases, mic, startMidi, bpm, a4Hz, realtime.now]);

  const finish = useCallback(async () => {
    const recorder = recorderRef.current, practice = practiceRef.current;
    if (!recorder || !practice) return;
    setPhase('finishing');
    await recorder.stop();
    useCases.wakeLock.release();
    await practice.recordDropouts(recorder.dropouts);
    const previous = await practice.loadPrevious().catch(() => new Map<number, PreviousNote>());
    setResult({ session: practice.session, previous, saveFailed: practice.saveFailed, failedBreaths: practice.failedBreaths });
    setPhase('result');
  }, [useCases]);

  /** 分け方を直し、計算し直した結果を出す */
  const edit = useCallback(async (change: (p: LongTonePractice) => Promise<unknown>) => {
    const practice = practiceRef.current;
    if (!practice) return;
    setEditing(true);
    try {
      await change(practice);
    } finally {
      setResult((r) => r && { ...r, session: practice.session, saveFailed: practice.saveFailed });
      setEditing(false);
    }
  }, []);

  const changeStart = useCallback((midi: number) => {
    setStartMidi(midi);
    void edit((p) => p.changeStart(midi));
  }, [edit]);
  const merge = useCallback((breath: number, note: number) => void edit((p) => p.merge(breath, note)), [edit]);
  const split = useCallback((breath: number, note: number, at: number) => void edit((p) => p.split(breath, note, at)), [edit]);
  const remove = useCallback(async () => {
    await practiceRef.current?.remove();
    practiceRef.current = null;
    setResult(null);
    setPhase('setup');
  }, []);
  const audioOf = useCallback(async (audioId: string) => (await practiceRef.current?.audioOf(audioId)) ?? null, []);
  const pitchOf = useCallback((breath: number) => practiceRef.current!.pitchOf(breath), []);

  return { phase, startMidi, setStartMidi, live, clipSeen, result, editing, open, close, start, finish, changeStart, merge, split, remove, audioOf, pitchOf };
}

export type LongToneState = ReturnType<typeof useLongTone>;
