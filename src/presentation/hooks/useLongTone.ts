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
  /** これまでの記録（新しい順） */
  listRecords(): Promise<LongToneSession[]>;
  openRecord(session: LongToneSession): LongTonePractice;
  /** 1回分をWAVで保存し、ファイル名を返す */
  exportWav(practice: LongTonePractice): Promise<string>;
  wakeLock: ScreenWakeLock;
};

export type LongToneResult = { session: LongToneSession; previous: Map<number, PreviousNote>; saveFailed: boolean; failedBreaths: number };

/** closed：録り方に選んでいない。setup：選んでいて、始めるのを待っている（どちらも練習画面のまま） */
export type LongTonePhase = 'closed' | 'setup' | 'practising' | 'finishing' | 'result' | 'records';

type Input = { mic: OpenedMicrophone | null; realtime: RealtimeState; level: LevelReading | null; bpm: number; a4Hz: number };

/** ロングトーンの状態（15-longtone.md） */
export function useLongTone(useCases: LongToneUseCases, { mic, realtime, level, bpm, a4Hz }: Input) {
  const [phase, setPhase] = useState<LongTonePhase>('closed');
  const [startMidi, setStartMidi] = useState(DEFAULT_START_MIDI);
  const [live, setLive] = useState(INITIAL_LIVE);
  const [clipSeen, setClipSeen] = useState(false);
  const [result, setResult] = useState<LongToneResult | null>(null);
  /** これまでの記録。null は読み込み中 */
  const [records, setRecords] = useState<LongToneSession[] | null>(null);
  /** 記録の一覧を閉じたときに戻る先。null なら、今の結果は一覧から開いたものではない */
  const [recordsFrom, setRecordsFrom] = useState<'closed' | 'setup' | null>(null);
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

  const select = useCallback((on: boolean) => setPhase(on ? 'setup' : 'closed'), []);
  const showRecords = useCallback(async (from: 'closed' | 'setup') => {
    practiceRef.current = null;
    setResult(null);
    setRecords(null);
    setRecordsFrom(from);
    setPhase('records');
    setRecords(await useCases.listRecords().catch(() => []));
  }, [useCases]);
  const leaveRecords = useCallback(() => {
    setPhase(recordsFrom ?? 'closed');
    setRecordsFrom(null);
  }, [recordsFrom]);
  const openRecord = useCallback(async (session: LongToneSession) => {
    const practice = useCases.openRecord(session);
    practiceRef.current = practice;
    const previous = await practice.loadPrevious().catch(() => new Map<number, PreviousNote>());
    setResult({ session, previous, saveFailed: false, failedBreaths: 0 });
    setPhase('result');
  }, [useCases]);
  const close = useCallback(() => {
    if (recordsFrom) return void showRecords(recordsFrom);
    practiceRef.current = null;
    setResult(null);
    setPhase('setup');
  }, [recordsFrom, showRecords]);
  /** 結果や記録の一覧から、画面の切り替えで離れる */
  const leave = useCallback(() => {
    practiceRef.current = null;
    setResult(null);
    setPhase(recordsFrom ?? 'setup');
    setRecordsFrom(null);
  }, [recordsFrom]);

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
    // 過去の記録を直しても、次の練習の始めの音は変えない
    if (!recordsFrom) setStartMidi(midi);
    void edit((p) => p.changeStart(midi));
  }, [edit, recordsFrom]);
  const merge = useCallback((breath: number, note: number) => void edit((p) => p.merge(breath, note)), [edit]);
  const split = useCallback((breath: number, note: number, at: number) => void edit((p) => p.split(breath, note, at)), [edit]);
  const remove = useCallback(async () => {
    await practiceRef.current?.remove();
    if (recordsFrom) return showRecords(recordsFrom);
    practiceRef.current = null;
    setResult(null);
    setPhase('setup');
  }, [recordsFrom, showRecords]);
  const audioOf = useCallback(async (audioId: string) => (await practiceRef.current?.audioOf(audioId)) ?? null, []);
  /** 音の高さの線。開き直した記録では、ここで計算する */
  const loadPitch = useCallback(async (breath: number) => {
    await practiceRef.current?.preparePitch(breath);
    return practiceRef.current?.pitchOf(breath) ?? null;
  }, []);
  const exportWav = useCallback(() => useCases.exportWav(practiceRef.current!), [useCases]);

  return {
    phase, startMidi, setStartMidi, live, clipSeen, result, editing, select, close, leave, start, finish, changeStart, merge, split, remove, audioOf, loadPitch, exportWav,
    records, isRecord: recordsFrom !== null, showRecords, leaveRecords, openRecord,
  };
}

export type LongToneState = ReturnType<typeof useLongTone>;
