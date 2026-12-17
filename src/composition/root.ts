/**
 * composition root：各層の組み立てはここだけで行う（08-architecture.md §8.2）。
 */
import { exportRecordingWav } from '../application/usecases/exportRecordingWav.ts';
import { openMicrophone } from '../application/usecases/openMicrophone.ts';
import { updatePreferences } from '../application/usecases/preferences.ts';
import { Recorder } from '../application/usecases/recorder.ts';
import { analyzeTuning } from '../application/usecases/tuningResult.ts';
import { WebAudioPlayer } from '../infrastructure/audio/WebAudioPlayer.ts';
import { WebMicrophone } from '../infrastructure/audio/WebMicrophone.ts';
import { DownloadWavExporter } from '../infrastructure/export/DownloadWavExporter.ts';
import { requestPersistence } from '../infrastructure/storage/db.ts';
import { IdbPreferencesStore } from '../infrastructure/storage/IdbPreferencesStore.ts';
import { SystemClock, SystemTimer } from '../infrastructure/system/SystemClock.ts';
import { WorkerAnalyzer } from '../infrastructure/worker/WorkerAnalyzer.ts';
import { WorkerRealtimeAnalyzer } from '../infrastructure/worker/WorkerRealtimeAnalyzer.ts';
import type { AppDependencies } from '../presentation/App.tsx';

export function composeApp(): AppDependencies {
  const microphone = new WebMicrophone();
  const player = new WebAudioPlayer();
  const exporter = new DownloadWavExporter();
  const clock = new SystemClock();
  const timer = new SystemTimer();
  const prefsStore = new IdbPreferencesStore();
  const analyzer = new WorkerAnalyzer();
  let realtime: WorkerRealtimeAnalyzer | null = null;

  return {
    recording: {
      openMicrophone: () => openMicrophone(microphone),
      closeMicrophone: () => microphone.close(),
      createRecorder: (mic) => new Recorder({ stream: mic.stream, settings: mic.settings, clock, timer }),
      exportWav: (rec) => exportRecordingWav(exporter, rec),
      play: (rec) => player.play(rec.samples, rec.sampleRate),
      stopPlayback: () => player.stop(),
      subscribeRealtime: (mic, cb) => {
        realtime ??= new WorkerRealtimeAnalyzer();
        const rt = realtime;
        rt.reset();
        const offChunk = mic.stream.onChunk((c) => rt.push(c.samples, mic.stream.sampleRate, c.frame));
        const offFrame = rt.onFrame(cb);
        return () => {
          offChunk();
          offFrame();
          rt.reset();
        };
      },
      analyzeTuning: (rec, note, referencePitchHz) =>
        analyzeTuning(analyzer, { samples: rec.samples, sampleRate: rec.sampleRate, note, referencePitchHz }),
    },
    preferences: {
      load: () => prefsStore.load(),
      update: (current, patch) => updatePreferences(prefsStore, current, patch),
      requestPersistence,
    },
  };
}
