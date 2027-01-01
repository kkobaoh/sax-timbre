import { useMemo, useState } from 'react';
import type { Preferences } from '../domain/model/preferences.ts';
import { clippedTakes } from '../domain/model/recording.ts';
import { GuideSheet } from './components/Guide.tsx';
import { NoteSheet, PlayingStyleSheet, SettingSheet } from './components/SelectionSheets.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { MetronomeStrip } from './components/MetronomePanel.tsx';
import { useLibrary, type LibraryUseCases } from './hooks/useLibrary.ts';
import { useMetronome } from './hooks/useMetronome.ts';
import { useLongTone, type LongToneUseCases } from './hooks/useLongTone.ts';
import { usePreferences, type PreferencesUseCases } from './hooks/usePreferences.ts';
import { useRecordingSession, type RecordingUseCases } from './hooks/useRecordingSession.ts';
import { HistoryScreen, type HistoryUseCases } from './screens/HistoryScreen.tsx';
import { LabScreen, type LabUseCases } from './screens/LabScreen.tsx';
import { LongToneScreen } from './screens/LongToneScreen.tsx';
import { MetronomeScreen } from './screens/MetronomeScreen.tsx';
import { RecordScreen } from './screens/RecordScreen.tsx';
import { ResultView } from './screens/ResultView.tsx';
import { TunerScreen } from './screens/TunerScreen.tsx';
import type { WrittenNote } from '../domain/music/note.ts';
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
  { id: 'tuner', label: 'チューナー' },
  { id: 'metronome', label: 'メトロノーム' },
  { id: 'record', label: '録音' },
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
  const [tab, setTab] = useState<Tab>('record');
  const [labOpen, setLabOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sheet, setSheet] = useState<'note' | 'setting' | 'style' | null>(null);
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

  // 録音が終わったら、結果を分析の画面で見せる
  const recorded = state.kind === 'result' ? state.recording : null;
  const [shown, setShown] = useState(recorded);
  if (recorded !== shown) {
    setShown(recorded);
    if (recorded) {
      setLabOpen(false);
      setTab('analysis');
    }
  }

  const openTab = (t: Tab) => {
    if (t === tab) return;
    deps.player.stop();
    setTab(t);
  };

  const newResult = () => {
    if (state.kind !== 'result') return null;
    const rec = state.recording;
    const a = typeof state.analysis === 'object' ? state.analysis : null;
    const discard = () => { deps.player.stop(); session.backToListening(); };
    return (
      <ResultView
        key={rec.startedAt.toISOString()}
        data={{
          startedAt: rec.startedAt, sampleRate: rec.sampleRate, samples: rec.samples, mic: rec.mic, clipped: rec.clipped,
          clippedTakes: a ? clippedTakes(rec.samples, a.takes.map((t) => t.take)) : [], dropouts: rec.dropouts,
          reachedLimit: rec.reachedLimit, targetTakes: 3,
        }}
        header={{
          note: state.context.note, settingName: library.settingName(state.context.settingId),
          styleName: library.styleName(state.context.playingStyleId), referencePitchHz: state.context.referencePitchHz,
        }}
        analysis={state.analysis}
        saved={state.saved !== null}
        onPlay={(range) => deps.player.play(rec.samples, rec.sampleRate, range)}
        onStopPlayback={() => deps.player.stop()}
        onPlaySamples={(s, fs) => deps.player.play(s, fs)}
        onExport={() => deps.history.exportWav(rec.samples, rec.sampleRate, rec.startedAt, state.context.note)}
        onSave={session.save}
        onRetake={() => { discard(); setTab('record'); }}
        onBack={discard}
      />
    );
  };

  if (longTone.phase !== 'closed') {
    return (
      <LongToneScreen
        longTone={longTone} metronome={metronome} state={state} realtime={session.realtime} level={session.level} a4Hz={prefs.referencePitchHz}
        player={deps.player} onTurnOn={() => void session.turnOn()}
        onOpenAnalysis={() => { longTone.close(); setTab('analysis'); }}
      />
    );
  }

  const openAnalysis = () => openTab('analysis');
  let screen;
  if (tab === 'tuner') {
    screen = (
      <TunerScreen
        state={state} realtime={session.realtime} prefs={prefs}
        onTurnOn={() => void session.turnOn()}
        onOpenAnalysis={openAnalysis}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
        onToggleHarmonics={(v) => void updatePrefs({ showRealtimeHarmonics: v })}
      />
    );
  } else if (tab === 'metronome') {
    screen = <MetronomeScreen m={metronome} />;
  } else if (tab === 'record') {
    screen = (
      <RecordScreen
        state={state}
        level={session.level}
        realtime={session.realtime}
        prefs={prefs}
        settingName={library.settingName(prefs.lastSettingId)}
        styleName={library.styleName(prefs.lastPlayingStyleId)}
        onTurnOn={() => void session.turnOn()}
        onStart={session.start}
        onStop={() => void session.stop()}
        onCancel={session.cancel}
        onNext={session.backToListening}
        onOpenAnalysis={openAnalysis}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
        onCloseFirstGuide={() => void updatePrefs({ guideSeen: true })}
        onOpenSheet={setSheet}
        metronome={metronome}
        onOpenLongTone={longTone.open}
      />
    );
  } else if (state.kind === 'result') {
    screen = newResult();
  } else if (labOpen) {
    screen = <LabScreen useCases={deps.lab} prefs={prefs} styles={library.styles} updatePrefs={updatePrefs} player={deps.player} onBack={() => setLabOpen(false)} />;
  } else {
    screen = <HistoryScreen useCases={deps.history} player={deps.player} settingName={library.settingName} styleName={library.styleName} onOpenLab={() => setLabOpen(true)} onOpenLongTones={() => { deps.player.stop(); void longTone.showRecords('closed'); }} />;
  }

  return (
    <>
      <div className={styles.screen}>{screen}</div>
      {(tab === 'tuner' || tab === 'analysis') && <MetronomeStrip m={metronome} />}
      <nav aria-label="画面の切り替え" className={styles.nav}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => openTab(id)}
            disabled={busy && id !== 'record'}
            title={busy && id !== 'record' ? '収録中は開けません' : undefined}
          >
            {label}
          </button>
        ))}
      </nav>
      {guideOpen && <GuideSheet onClose={() => setGuideOpen(false)} />}
      {settingsOpen && (
        <SettingsSheet prefs={prefs} persisted={persisted} onChange={(p) => void updatePrefs(p)} onClose={() => setSettingsOpen(false)} />
      )}
      {sheet === 'note' && (
        <NoteSheet value={prefs.lastNote} enabled={prefs.enabledNotes} onSelect={(n: WrittenNote) => { void updatePrefs({ lastNote: n }); setSheet(null); }} onClose={() => setSheet(null)} />
      )}
      {sheet === 'setting' && (
        <SettingSheet settings={library.settings} value={prefs.lastSettingId} onSave={library.saveSetting}
          onSelect={(id) => { void updatePrefs({ lastSettingId: id }); setSheet(null); }} onClose={() => setSheet(null)} />
      )}
      {sheet === 'style' && (
        <PlayingStyleSheet styles={library.styles} value={prefs.lastPlayingStyleId} onSave={library.saveStyle}
          onSelect={(id) => { void updatePrefs({ lastPlayingStyleId: id }); setSheet(null); }} onClose={() => setSheet(null)} />
      )}
    </>
  );
}
