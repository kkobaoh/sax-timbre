import { useCallback, useEffect, useRef, useState } from 'react';
import type { MicUnavailableReason, OpenedMicrophone } from '../../application/ports/Microphone.ts';
import type { RealtimeFrame } from '../../application/ports/RealtimeAnalyzer.ts';
import type { OpenMicrophoneResult } from '../../application/usecases/openMicrophone.ts';
import type { LevelReading, Recorder, TakeProgress } from '../../application/usecases/recorder.ts';
import type { SaveContext } from '../../application/usecases/recordings.ts';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import type { MicSettings } from '../../domain/model/mic.ts';
import type { Recording } from '../../domain/model/recording.ts';
import type { WrittenNote } from '../../domain/music/note.ts';

/** 録音画面が使うユースケース（composition root が組み立てる） */
export type RecordingUseCases = {
  openMicrophone(): Promise<OpenMicrophoneResult>;
  closeMicrophone(): Promise<void>;
  createRecorder(mic: OpenedMicrophone): Recorder;
  /** チューナーとリアルタイム倍音を受け取る。戻り値で止める */
  subscribeRealtime(mic: OpenedMicrophone, cb: (f: RealtimeFrame) => void): () => void;
  analyze(rec: CapturedRecording, note: WrittenNote, referencePitchHz: number): Promise<AnalysisResult>;
  save(rec: CapturedRecording, analysis: AnalysisResult | null, ctx: Omit<SaveContext, 'appVersion'>): Promise<Recording>;
};

export type RealtimeState = {
  hz: number | null;
  harmonics: number[] | null;
  /** 直近の高さ（秒、Hz）。表示用に約6秒分 */
  trace: { t: number; hz: number | null }[];
  now: number;
};

const EMPTY_REALTIME: RealtimeState = { hz: null, harmonics: null, trace: [], now: 0 };

/** 収録したときの選択（音・セッティング・吹き方・基準ピッチ） */
export type CaptureContext = { note: WrittenNote; settingId: string | null; playingStyleId: string | null; referencePitchHz: number };

type Base = { mic: MicSettings; sampleRate: number };

/** 録音画面の状態（03-screens.md §3.1） */
export type SessionState =
  | { kind: 'mic-off' }
  | { kind: 'opening' }
  | { kind: 'mic-denied' }
  | { kind: 'failed'; reason: MicUnavailableReason }
  | ({ kind: 'listening' } & Base)
  | ({ kind: 'capturing'; seconds: number; takes: TakeProgress | null } & Base)
  | ({ kind: 'stopping' } & Base)
  | ({
      kind: 'result';
      recording: CapturedRecording;
      context: CaptureContext;
      analysis: AnalysisResult | 'pending' | 'failed';
      saved: Recording | null;
    } & Base);

export function useRecordingSession(useCases: RecordingUseCases, context: CaptureContext) {
  const [state, setState] = useState<SessionState>({ kind: 'mic-off' });
  const [level, setLevel] = useState<LevelReading | null>(null);
  const [mic, setMic] = useState<OpenedMicrophone | null>(null);
  const [realtime, setRealtime] = useState<RealtimeState>(EMPTY_REALTIME);
  const recorderRef = useRef<Recorder | null>(null);
  const stopRealtimeRef = useRef<(() => void) | null>(null);
  const contextRef = useRef(context);
  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  const dispose = useCallback(() => {
    stopRealtimeRef.current?.();
    stopRealtimeRef.current = null;
    recorderRef.current?.dispose();
    recorderRef.current = null;
  }, []);

  useEffect(
    () => () => {
      dispose();
      void useCases.closeMicrophone();
    },
    [dispose, useCases],
  );

  /** 結果画面に移り、区切りと指標を計算する */
  const showResult = useCallback(
    (base: Base, recording: CapturedRecording) => {
      const ctx = contextRef.current;
      setState({ kind: 'result', ...base, recording, context: ctx, analysis: 'pending', saved: null });
      const same = (s: SessionState) => s.kind === 'result' && s.recording === recording;
      useCases
        .analyze(recording, ctx.note, ctx.referencePitchHz)
        .then((analysis) => setState((s) => (same(s) ? { ...s, analysis } as SessionState : s)))
        .catch(() => setState((s) => (same(s) ? { ...s, analysis: 'failed' } as SessionState : s)));
    },
    [useCases],
  );

  const turnOn = useCallback(async () => {
    setState({ kind: 'opening' });
    const r = await useCases.openMicrophone();
    if (r.kind === 'denied') return setState({ kind: 'mic-denied' });
    if (r.kind === 'failed') return setState({ kind: 'failed', reason: r.reason });
    dispose();
    const recorder = useCases.createRecorder(r.mic);
    recorderRef.current = recorder;
    setMic(r.mic);
    const base = { mic: recorder.micSettings, sampleRate: recorder.sampleRate };
    recorder.onLevel(setLevel);
    recorder.onProgress((seconds) => setState((s) => (s.kind === 'capturing' ? { ...s, seconds } : s)));
    recorder.onTakes((takes) => setState((s) => (s.kind === 'capturing' ? { ...s, takes } : s)));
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
    setState({ kind: 'capturing', mic: rec.micSettings, sampleRate: rec.sampleRate, seconds: 0, takes: null });
  }, []);

  const stop = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec?.isCapturing) return;
    const base = { mic: rec.micSettings, sampleRate: rec.sampleRate };
    setState({ kind: 'stopping', ...base });
    try {
      showResult(base, await rec.stop());
    } catch {
      // 待っている間に自動停止した：onAutoStop で結果に移っている
    }
  }, [showResult]);

  /** 収録を捨てて待機に戻る */
  const cancel = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    rec.cancel();
    setState({ kind: 'listening', mic: rec.micSettings, sampleRate: rec.sampleRate });
  }, []);

  const backToListening = useCallback(() => {
    const rec = recorderRef.current;
    if (rec) setState({ kind: 'listening', mic: rec.micSettings, sampleRate: rec.sampleRate });
    else setState({ kind: 'mic-off' });
  }, []);

  const save = useCallback(async () => {
    if (state.kind !== 'result' || state.saved) return;
    const { recording, analysis, context: ctx } = state;
    const saved = await useCases.save(recording, typeof analysis === 'object' ? analysis : null, ctx);
    setState((s) => (s.kind === 'result' && s.recording === recording ? { ...s, saved } : s));
  }, [state, useCases]);

  return { state, mic, level, realtime, turnOn, start, stop, cancel, backToListening, save };
}
