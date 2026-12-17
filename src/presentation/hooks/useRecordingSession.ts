import { useCallback, useEffect, useRef, useState } from 'react';
import type { OpenedMicrophone } from '../../application/ports/Microphone.ts';
import type { OpenMicrophoneResult } from '../../application/usecases/openMicrophone.ts';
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
};

/** 録音画面の状態（03-screens.md §3.1。R1の範囲） */
export type SessionState =
  | { kind: 'mic-off' }
  | { kind: 'opening' }
  | { kind: 'mic-denied' }
  | { kind: 'failed'; message: string }
  | { kind: 'listening'; mic: MicSettings; sampleRate: number }
  | { kind: 'capturing'; mic: MicSettings; sampleRate: number; seconds: number }
  | { kind: 'stopping'; mic: MicSettings; sampleRate: number }
  | { kind: 'result'; mic: MicSettings; sampleRate: number; recording: CapturedRecording };

export function useRecordingSession(useCases: RecordingUseCases) {
  const [state, setState] = useState<SessionState>({ kind: 'mic-off' });
  const [level, setLevel] = useState<LevelReading | null>(null);
  const recorderRef = useRef<Recorder | null>(null);

  const dispose = useCallback(() => {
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
    recorder.onAutoStop((recording) => setState({ kind: 'result', ...base, recording }));
    setState({ kind: 'listening', ...base });
  }, [dispose, useCases]);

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
      setState({ kind: 'result', ...base, recording });
    } catch {
      // 待っている間に上限で自動停止した：onAutoStop で結果に移っている
    }
  }, []);

  const backToListening = useCallback(() => {
    const rec = recorderRef.current;
    useCases.stopPlayback();
    if (rec) setState({ kind: 'listening', mic: rec.micSettings, sampleRate: rec.sampleRate });
    else setState({ kind: 'mic-off' });
  }, [useCases]);

  return { state, level, turnOn, start, stop, backToListening };
}
