import { useMemo, useState } from 'react';
import type { Preferences } from '../domain/model/preferences.ts';
import { clippedTakes } from '../domain/model/recording.ts';
import { GuideSheet } from './components/Guide.tsx';
import { LevelSheet } from './components/LevelSheet.tsx';
import { MetronomeSheet, MetronomeStrip } from './components/MetronomePanel.tsx';
import { PlayingStyleSheet, SettingSheet } from './components/SelectionSheets.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { useLibrary, type LibraryUseCases } from './hooks/useLibrary.ts';
import { useMetronome } from './hooks/useMetronome.ts';
import { useLongTone, type LongToneUseCases } from './hooks/useLongTone.ts';
import { usePreferences, type PreferencesUseCases } from './hooks/usePreferences.ts';
import { useRecordingSession, type RecordingUseCases, type SessionState } from './hooks/useRecordingSession.ts';
import { HistoryScreen, type HistoryUseCases } from './screens/HistoryScreen.tsx';
import { LabScreen, type LabUseCases } from './screens/LabScreen.tsx';
import { LongToneLive, TakesLive } from './screens/LiveScreen.tsx';
import { LongToneScreen } from './screens/LongToneScreen.tsx';
import { PracticeScreen, type PracticeSheet } from './screens/PracticeScreen.tsx';
import { ResultView } from './screens/ResultView.tsx';
import { TakesSummary } from './screens/TakesSummary.tsx';
import type { Metronome } from '../application/ports/Metronome.ts';
import styles from './App.module.css';

export type Player = {
  play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>;
  stop(): void;
};

/** 画面が使うユースケース。composition root が組み立てて渡す */
export type AppDependencies = {
  recording: RecordingUseCases;
  library: LibraryUseCases;
  history: HistoryUseCases;
  lab: LabUseCases;
  player: Player;
  metronome: Metronome;
  longTone: LongToneUseCases;
  preferences: PreferencesUseCases;
};

const TABS = [
  { id: 'practice', label: '練習' },
  { id: 'analysis', label: '分析' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function App({ deps }: { deps: AppDependencies }) {
  const { prefs, persisted, update } = usePreferences(deps.preferences);
  if (!prefs) return <p className={styles.loading}>読み込み中…<span className={styles.loadingHint}>長くかかるときは、このアプリを開いているほかのタブを閉じてください。</span></p>;
  return <LoadedApp deps={deps} prefs={prefs} persisted={persisted} updatePrefs={update} />;
}

type LoadedProps = {
  deps: AppDependencies;
  prefs: Preferences;
  persisted: boolean | null;
  updatePrefs: (patch: Partial<Preferences>) => Promise<void>;
};

function LoadedApp({ deps, prefs, persisted, updatePrefs }: LoadedProps) {
  const [tab, setTab] = useState<Tab>('practice');
  const [labOpen, setLabOpen] = useState(false);
  const [sheet, setSheet] = useState<PracticeSheet | 'setting' | 'style' | null>(null);
  const library = useLibrary(deps.library);
  const context = useMemo(
    () => ({ note: prefs.lastNote, settingId: prefs.lastSettingId, playingStyleId: prefs.lastPlayingStyleId, referencePitchHz: prefs.referencePitchHz }),
    [prefs.lastNote, prefs.lastSettingId, prefs.lastPlayingStyleId, prefs.referencePitchHz],
  );
  const session = useRecordingSession(deps.recording, context);
  const { state } = session;
  const busy = state.kind === 'capturing' || state.kind === 'stopping';
  const longTone = useLongTone(deps.longTone, {
    mic: session.mic, realtime: session.realtime, level: session.level, bpm: prefs.metronome.bpm, a4Hz: prefs.referencePitchHz,
  });
  const metronome = useMetronome(deps.metronome, prefs.metronome, (m) => void updatePrefs({ metronome: m }), busy || longTone.phase === 'practising');

  const recording = busy || longTone.phase === 'practising' || longTone.phase === 'finishing';
  /** ロングトーンの結果か記録を、画面の切り替えの上に重ねて見せている */
  const overLongTone = longTone.phase === 'result' || longTone.phase === 'records';
  // 保存できなかった録音は、押し間違いで消えないように、結果の中のボタンでだけ離れる
  const locked = recording || (longTone.phase === 'result' && longTone.result?.saveFailed === true);

  const openTab = (t: Tab) => {
    if (t === tab && !overLongTone) return;
    deps.player.stop();
    if (overLongTone) longTone.leave();
    setTab(t);
  };
  const openAnalysis = () => openTab('analysis');

  const startLongTone = () => {
    deps.player.stop();
    longTone.start();
    if (!metronome.running) void metronome.toggle();
  };

  const newResult = (r: Extract<SessionState, { kind: 'result' }>, detailed: boolean) => {
    const rec = r.recording;
    const a = typeof r.analysis === 'object' ? r.analysis : null;
    const key = rec.startedAt.toISOString();
    const discard = () => { deps.player.stop(); session.backToListening(); };
    const common = {
      data: {
        startedAt: rec.startedAt, sampleRate: rec.sampleRate, samples: rec.samples, mic: rec.mic, clipped: rec.clipped,
        clippedTakes: a ? clippedTakes(rec.samples, a.takes.map((t) => t.take)) : [], dropouts: rec.dropouts,
        reachedLimit: rec.reachedLimit, targetTakes: 3,
      },
      analysis: r.analysis,
      saved: r.saved !== null,
      onStopPlayback: () => deps.player.stop(),
      onSave: session.save,
      onBack: discard,
    };
    const play = (range?: { start: number; end: number }) => deps.player.play(rec.samples, rec.sampleRate, range);
    if (!detailed) {
      return (
        <TakesSummary key={key} {...common} note={r.context.note} onPlay={play}
          onMore={() => { setLabOpen(false); openAnalysis(); }}
          onAgain={() => { deps.player.stop(); session.start(); }} />
      );
    }
    return (
      <ResultView
        key={key} {...common}
        header={{
          note: r.context.note, settingName: library.settingName(r.context.settingId),
          styleName: library.styleName(r.context.playingStyleId), referencePitchHz: r.context.referencePitchHz,
        }}
        onPlay={play}
        onPlaySamples={(samples, fs) => deps.player.play(samples, fs)}
        onExport={() => deps.history.exportWav(rec.samples, rec.sampleRate, rec.startedAt, r.context.note)}
        onRetake={() => { discard(); setTab('practice'); }}
      />
    );
  };

  const live = { metronome, realtime: session.realtime, level: session.level, a4Hz: prefs.referencePitchHz };
  let screen;
  if (longTone.phase === 'practising') {
    screen = <LongToneLive {...live} longTone={longTone} onFinish={() => { metronome.stop(); void longTone.finish(); }} />;
  } else if (longTone.phase === 'finishing' || overLongTone) {
    screen = <LongToneScreen longTone={longTone} player={deps.player} onAgain={startLongTone} />;
  } else if (state.kind === 'capturing' || state.kind === 'stopping') {
    screen = <TakesLive {...live} state={state} onStop={() => void session.stop()} onCancel={session.cancel} />;
  } else if (tab === 'practice') {
    screen = state.kind === 'result' ? newResult(state, false) : (
      <PracticeScreen
        state={state} level={session.level} realtime={session.realtime} prefs={prefs} metronome={metronome}
        mode={longTone.phase === 'setup' ? 'longtone' : 'takes'}
        onMode={(m) => longTone.select(m === 'longtone')}
        onNote={(n) => void updatePrefs({ lastNote: n })}
        startMidi={longTone.startMidi} onStartMidi={longTone.setStartMidi}
        onTurnOn={() => void session.turnOn()}
        onStart={longTone.phase === 'setup' ? startLongTone : session.start}
        onOpenAnalysis={openAnalysis}
        onOpenSheet={setSheet}
        onCloseFirstGuide={() => void updatePrefs({ guideSeen: true })}
      />
    );
  } else if (state.kind === 'result') {
    screen = newResult(state, true);
  } else if (labOpen) {
    screen = <LabScreen useCases={deps.lab} prefs={prefs} styles={library.styles} updatePrefs={updatePrefs} player={deps.player} onBack={() => setLabOpen(false)} />;
  } else {
    screen = (
      <HistoryScreen
        useCases={deps.history} player={deps.player} settingName={library.settingName} styleName={library.styleName} onOpenLab={() => setLabOpen(true)}
        onOpenLongTones={() => { deps.player.stop(); void longTone.showRecords(longTone.phase === 'setup' ? 'setup' : 'closed'); }}
      />
    );
  }

  return (
    <>
      <div className={styles.screen}>{screen}</div>
      {tab === 'analysis' && <MetronomeStrip m={metronome} />}
      <nav aria-label="画面の切り替え" className={styles.nav}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => openTab(id)}
            disabled={locked && tab !== id}
            title={recording && tab !== id ? '録音中は開けません' : undefined}
          >
            {label}
          </button>
        ))}
      </nav>
      {sheet === 'guide' && <GuideSheet onClose={() => setSheet(null)} />}
      {sheet === 'metronome' && <MetronomeSheet m={metronome} onClose={() => setSheet(null)} />}
      {sheet === 'level' && state.kind === 'listening' && (
        <LevelSheet level={session.level} mic={state.mic} sampleRate={state.sampleRate} onClose={() => setSheet(null)} />
      )}
      {sheet === 'settings' && (
        <SettingsSheet
          prefs={prefs} persisted={persisted} settingName={prefs.lastSettingId ? library.settingName(prefs.lastSettingId) : '指定なし'} styleName={prefs.lastPlayingStyleId ? library.styleName(prefs.lastPlayingStyleId) : '指定なし'}
          realtime={'mic' in state ? session.realtime : null}
          onChange={(p) => void updatePrefs(p)} onOpenSetting={() => setSheet('setting')} onOpenStyle={() => setSheet('style')} onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'setting' && (
        <SettingSheet settings={library.settings} value={prefs.lastSettingId} onSave={library.saveSetting}
          onSelect={(id) => { void updatePrefs({ lastSettingId: id }); setSheet('settings'); }} onClose={() => setSheet('settings')} />
      )}
      {sheet === 'style' && (
        <PlayingStyleSheet styles={library.styles} value={prefs.lastPlayingStyleId} onSave={library.saveStyle}
          onSelect={(id) => { void updatePrefs({ lastPlayingStyleId: id }); setSheet('settings'); }} onClose={() => setSheet('settings')} />
      )}
    </>
  );
}
