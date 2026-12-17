import { useCallback, useEffect, useRef, useState } from 'react';
import type { OpenedMicrophone } from '../../application/ports/Microphone.ts';
import type { RealtimeFrame } from '../../application/ports/RealtimeAnalyzer.ts';
import type { OpenMicrophoneResult } from '../../application/usecases/openMicrophone.ts';
import type { TuningResult } from '../../application/usecases/tuningResult.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import type { LevelReading, Recorder } from '../../application/usecases/recorder.ts';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import type { MicSettings } from '../../domain/model/mic.ts';

/** 録音画面が使うユースケース（composition root が組み立てる） */
export type RecordingUseCases = {
  openMicrophone(): Promise<OpenMicrophoneResult>;
  closeMicrophone(): Promise<void>;
  createRecorder(mic: OpenedMicrophone): Recorder;
  exportWav(rec: CapturedRecording): Promise<string>;
  play(rec: CapturedRecording): Promise<void>;
  stopPlayback(): void;
  /** チューナーとリアルタイム倍音を受け取る。戻り値で止める */
  subscribeRealtime(mic: OpenedMicrophone, cb: (f: RealtimeFrame) => void): () => void;
  analyzeTuning(rec: CapturedRecording, note: WrittenNote, referencePitchHz: number): Promise<TuningResult>;
};

export type RealtimeState = {
  hz: number | null;
  harmonics: number[] | null;
  /** 直近の高さ（秒、Hz）。表示用に約6秒分 */
  trace: { t: number; hz: number | null }[];
  now: number;
};

const EMPTY_REALTIME: RealtimeState = { hz: null, harmonics: null, trace: [], now: 0 };

/** 録音画面の状態（03-screens.md §3.1。R1の範囲） */
export type SessionState =
  | { kind: 'mic-off' }
  | { kind: 'opening' }
  | { kind: 'mic-denied' }
  | { kind: 'failed'; message: string }
  | { kind: 'listening'; mic: MicSettings; sampleRate: number }
  | { kind: 'capturing'; mic: MicSettings; sampleRate: number; seconds: number }
  | { kind: 'stopping'; mic: MicSettings; sampleRate: number }
  | { kind: 'result'; mic: MicSettings; sampleRate: number; recording: CapturedRecording; tuning: TuningResult | 'pending' | 'failed' };

export function useRecordingSession(useCases: RecordingUseCases, tuningOptions: { note: WrittenNote; referencePitchHz: number }) {
  const [state, setState] = useState<SessionState>({ kind: 'mic-off' });
  const [level, setLevel] = useState<LevelReading | null>(null);
  const [realtime, setRealtime] = useState<RealtimeState>(EMPTY_REALTIME);
  const recorderRef = useRef<Recorder | null>(null);
  const stopRealtimeRef = useRef<(() => void) | null>(null);
  const tuningRef = useRef(tuningOptions);
  useEffect(() => {
    tuningRef.current = tuningOptions;
  }, [tuningOptions]);

  const dispose = useCallback(() => {
    stopRealtimeRef.current?.();
    stopRealtimeRef.current = null;
    recorderRef.current?.dispose();
    recorderRef.current = null;
  }, []);

  /** 結果画面に移り、高さのずれと揺れを計算する */
  const showResult = useCallback(
    (base: { mic: MicSettings; sampleRate: number }, recording: CapturedRecording) => {
      setState({ kind: 'result', ...base, recording, tuning: 'pending' });
      const { note, referencePitchHz } = tuningRef.current;
      useCases
        .analyzeTuning(recording, note, referencePitchHz)
        .then((tuning) => setState((s) => (s.kind === 'result' && s.recording === recording ? { ...s, tuning } : s)))
        .catch(() => setState((s) => (s.kind === 'result' && s.recording === recording ? { ...s, tuning: 'failed' } : s)));
    },
    [useCases],
  );

  useEffect(
    () => () => {
      dispose();
      void useCases.closeMicrophone();
    },
    [dispose, useCases],
  );

  const turnOn = useCallback(async () => {
    setState({ kind: 'opening' });
    const r = await useCases.openMicrophone();
    if (r.kind === 'denied') return setState({ kind: 'mic-denied' });
    if (r.kind === 'failed') return setState({ kind: 'failed', message: r.message });
    dispose();
    const recorder = useCases.createRecorder(r.mic);
    recorderRef.current = recorder;
    const base = { mic: recorder.micSettings, sampleRate: recorder.sampleRate };
    recorder.onLevel(setLevel);
    recorder.onProgress((seconds) =>
      setState((s) => (s.kind === 'capturing' ? { ...s, seconds } : s)),
    );
    recorder.onAutoStop((recording) => showResult(base, recording));
    stopRealtimeRef.current = useCases.subscribeRealtime(r.mic, (f) =>
      setRealtime((prev) => {
        const t = f.frame / recorder.sampleRate;
        const trace = [...prev.trace.filter((p) => p.t > t - 6), { t, hz: f.hz }];
        return { hz: f.hz, harmonics: f.harmonics, trace, now: t };
      }),
    );
    setState({ kind: 'listening', ...base });
  }, [dispose, showResult, useCases]);

  const start = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    rec.start();
    setState({ kind: 'capturing', mic: rec.micSettings, sampleRate: rec.sampleRate, seconds: 0 });
  }, []);

  const stop = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec?.isCapturing) return;
    const base = { mic: rec.micSettings, sampleRate: rec.sampleRate };
    setState({ kind: 'stopping', ...base });
    try {
      const recording = await rec.stop();
      showResult(base, recording);
    } catch {
      // 待っている間に上限で自動停止した：onAutoStop で結果に移っている
    }
  }, [showResult]);

  const backToListening = useCallback(() => {
    const rec = recorderRef.current;
    useCases.stopPlayback();
    if (rec) setState({ kind: 'listening', mic: rec.micSettings, sampleRate: rec.sampleRate });
    else setState({ kind: 'mic-off' });
  }, [useCases]);

  return { state, level, realtime, turnOn, start, stop, backToListening };
}
