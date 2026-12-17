/**
 * composition root：各層の組み立てはここだけで行う（08-architecture.md §8.2）。
 */
import { exportRecordingWav } from '../application/usecases/exportRecordingWav.ts';
import { openMicrophone } from '../application/usecases/openMicrophone.ts';
import { Recorder } from '../application/usecases/recorder.ts';
import { WebAudioPlayer } from '../infrastructure/audio/WebAudioPlayer.ts';
import { WebMicrophone } from '../infrastructure/audio/WebMicrophone.ts';
import { DownloadWavExporter } from '../infrastructure/export/DownloadWavExporter.ts';
import { SystemClock, SystemTimer } from '../infrastructure/system/SystemClock.ts';
import type { AppDependencies } from '../presentation/App.tsx';

export function composeApp(): AppDependencies {
  const microphone = new WebMicrophone();
  const player = new WebAudioPlayer();
  const exporter = new DownloadWavExporter();
  const clock = new SystemClock();
  const timer = new SystemTimer();

  return {
    recording: {
      openMicrophone: () => openMicrophone(microphone),
      closeMicrophone: () => microphone.close(),
      createRecorder: (mic) => new Recorder({ stream: mic.stream, settings: mic.settings, clock, timer }),
      exportWav: (rec) => exportRecordingWav(exporter, rec),
      play: (rec) => player.play(rec.samples, rec.sampleRate),
      stopPlayback: () => player.stop(),
    },
  };
}
