/**
 * composition root：各層の組み立てはここだけで行う（08-architecture.md §8.2）。
 */
import { exportRecordingWav } from '../application/usecases/exportRecordingWav.ts';
import { BreathRecorder } from '../application/usecases/breathRecorder.ts';
import { savePlayingStyle, saveSetting } from '../application/usecases/library.ts';
import { LongTonePractice } from '../application/usecases/longTonePractice.ts';
import { openMicrophone } from '../application/usecases/openMicrophone.ts';
import { updatePreferences } from '../application/usecases/preferences.ts';
import { Recorder } from '../application/usecases/recorder.ts';
import { analysisFor, analyzeCapture, loadRecording, saveRecording } from '../application/usecases/recordings.ts';
import { labRecordings, runLabAnalysis } from '../application/usecases/runLabAnalysis.ts';
import { withClickRemoval } from '../application/usecases/withClickRemoval.ts';
import { ANALYSIS_VERSION, DEFAULT_SEGMENTATION } from '../domain/model/params.ts';
import { fromPcm16 } from '../domain/model/recording.ts';
import { localDay } from '../domain/validation/adoption.ts';
import { WebAudioMetronome } from '../infrastructure/audio/WebAudioMetronome.ts';
import { WebAudioPlayer } from '../infrastructure/audio/WebAudioPlayer.ts';
import { WebMicrophone } from '../infrastructure/audio/WebMicrophone.ts';
import { DownloadWavExporter } from '../infrastructure/export/DownloadWavExporter.ts';
import { requestPersistence } from '../infrastructure/storage/db.ts';
import { CryptoIdGenerator, IdbLongToneRepository, IdbPlayingStyleRepository, IdbRecordingRepository, IdbSettingRepository } from '../infrastructure/storage/IdbRepositories.ts';
import { IdbPreferencesStore } from '../infrastructure/storage/IdbPreferencesStore.ts';
import { SystemClock, SystemTimer } from '../infrastructure/system/SystemClock.ts';
import { applyTheme } from '../infrastructure/system/applyTheme.ts';
import { WebScreenWakeLock } from '../infrastructure/system/WebScreenWakeLock.ts';
import { WorkerLongToneAnalyzer } from '../infrastructure/worker/WorkerLongToneAnalyzer.ts';
import { runConcurrently, WorkerAnalyzer } from '../infrastructure/worker/WorkerAnalyzer.ts';
import { WorkerRealtimeAnalyzer } from '../infrastructure/worker/WorkerRealtimeAnalyzer.ts';
import type { AppDependencies } from '../presentation/App.tsx';

/** 保存する録音に記録するアプリの版 */
export const APP_VERSION = '0.1.0';

export function composeApp(): AppDependencies {
  const microphone = new WebMicrophone();
  const metronome = new WebAudioMetronome();
  const player = new WebAudioPlayer();
  const exporter = new DownloadWavExporter();
  const clock = new SystemClock();
  const timer = new SystemTimer();
  const prefsStore = new IdbPreferencesStore();
  const analyzer = new WorkerAnalyzer();
  const repo = new IdbRecordingRepository();
  const settings = new IdbSettingRepository();
  const styles = new IdbPlayingStyleRepository();
  const longtones = new IdbLongToneRepository();
  const longToneAnalyzer = new WorkerLongToneAnalyzer();
  const ids = new CryptoIdGenerator();
  const practiceDeps = { analyzer: longToneAnalyzer, repo: longtones, ids };
  let realtime: WorkerRealtimeAnalyzer | null = null;
  const tzOffset = () => new Date().getTimezoneOffset();

  return {
    recording: {
      openMicrophone: async () => {
        const r = await openMicrophone(microphone);
        if (r.kind !== 'opened') return r;
        return { ...r, mic: { ...r.mic, stream: withClickRemoval(r.mic.stream, () => metronome.isAudible()) } };
      },
      closeMicrophone: () => microphone.close(),
      createRecorder: (mic) => new Recorder({ stream: mic.stream, settings: mic.settings, clock, timer }, { segmentation: DEFAULT_SEGMENTATION }),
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
      analyze: (rec, note, referencePitchHz) => analyzeCapture(analyzer, clock, rec, { note, referencePitchHz }),
      save: (rec, analysis, ctx) => saveRecording({ repo, ids }, rec, analysis, { ...ctx, appVersion: APP_VERSION }),
    },
    library: {
      listSettings: () => settings.list(),
      saveSetting: (input, existing) => saveSetting({ repo: settings, ids, clock }, input, existing),
      listStyles: () => styles.list(),
      saveStyle: (input, existing) => savePlayingStyle({ repo: styles, ids, clock }, input, existing),
    },
    history: {
      list: (note) => repo.list(note),
      open: async (id) => {
        const loaded = await loadRecording(repo, id);
        if (!loaded) return null;
        return { recording: loaded.recording, samples: loaded.samples, analysis: await analysisFor(analyzer, clock, loaded, ANALYSIS_VERSION) };
      },
      delete: (id) => repo.delete(id),
      exportWav: (samples, sampleRate, startedAt, note) => exportRecordingWav(exporter, { samples, sampleRate, startedAt }, note),
    },
    lab: {
      recordings: (a) => labRecordings(repo, a),
      dayOf: (iso) => localDay(iso, tzOffset()),
      run: (a, params, opts) =>
        runLabAnalysis({ repo, analyzer, clock, tzOffsetMinutes: tzOffset() }, a, params, {
          ...opts,
          analyzeMany: (jobs) => runConcurrently(jobs, analyzer.size),
        }),
      loadSamples: async (id) => {
        const r = await repo.get(id);
        const audio = r && (await repo.getAudio(r.audioId));
        return audio ? { samples: fromPcm16(audio.pcm16), sampleRate: audio.sampleRate } : null;
      },
    },
    longTone: {
      createRecorder: (mic) => new BreathRecorder({ stream: mic.stream, timer }),
      createPractice: (ctx) => LongTonePractice.begin(practiceDeps, { ...ctx, startedAt: clock.now(), appVersion: APP_VERSION }),
      listRecords: async () => (await longtones.list()).reverse(),
      openRecord: (session) => LongTonePractice.reopen(practiceDeps, session),
      exportWav: (practice) => practice.exportWav(exporter),
      wakeLock: new WebScreenWakeLock(),
    },
    player,
    metronome,
    preferences: {
      applyTheme,
      load: () => prefsStore.load(),
      update: (current, patch) => updatePreferences(prefsStore, current, patch),
      requestPersistence,
    },
  };
}
