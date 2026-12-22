import { useMemo, useState } from 'react';
import type { Preferences } from '../domain/model/preferences.ts';
import { clippedTakes } from '../domain/model/recording.ts';
import { NoteSheet, PlayingStyleSheet, SettingSheet } from './components/SelectionSheets.tsx';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { MetronomeStrip } from './components/MetronomePanel.tsx';
import { useLibrary, type LibraryUseCases } from './hooks/useLibrary.ts';
import { useMetronome } from './hooks/useMetronome.ts';
import { usePreferences, type PreferencesUseCases } from './hooks/usePreferences.ts';
import { useRecordingSession, type RecordingUseCases } from './hooks/useRecordingSession.ts';
import { HistoryScreen, type HistoryUseCases } from './screens/HistoryScreen.tsx';
import { LabScreen, type LabUseCases } from './screens/LabScreen.tsx';
import { RecordScreen } from './screens/RecordScreen.tsx';
import { ResultView } from './screens/ResultView.tsx';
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
  preferences: PreferencesUseCases;
};

type Tab = 'record' | 'history' | 'lab';

export function App({ deps }: { deps: AppDependencies }) {
  const { prefs, persisted, update } = usePreferences(deps.preferences);
  if (!prefs) return <p className={styles.loading}>読み込み中…</p>;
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
  const metronome = useMetronome(deps.metronome, prefs.metronome, (m) => void updatePrefs({ metronome: m }), busy);

  let recordTab;
  if (state.kind === 'result') {
    const rec = state.recording;
    const a = typeof state.analysis === 'object' ? state.analysis : null;
    recordTab = (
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
        onRetake={() => { deps.player.stop(); session.backToListening(); }}
      />
    );
  } else {
    recordTab = (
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
        onOpenHistory={() => setTab('history')}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSheet={setSheet}
        onToggleHarmonics={(v) => void updatePrefs({ showRealtimeHarmonics: v })}
        metronome={metronome}
      />
    );
  }

  const screen =
    tab === 'record' ? recordTab
    : tab === 'history' ? (
      <HistoryScreen useCases={deps.history} player={deps.player} settingName={library.settingName} styleName={library.styleName} onOpenLab={() => setTab('lab')} />
    ) : (
      <LabScreen useCases={deps.lab} prefs={prefs} styles={library.styles} updatePrefs={updatePrefs} player={deps.player} onBack={() => setTab('history')} />
    );

  return (
    <>
      <div className={styles.screen}>{screen}</div>
      {(tab !== 'record' || state.kind === 'result') && <MetronomeStrip m={metronome} />}
      <nav aria-label="画面の切り替え" className={styles.nav}>
        <button type="button" aria-current={tab === 'record' ? 'page' : undefined} onClick={() => setTab('record')}>
          録音
        </button>
        <button
          type="button"
          aria-current={tab !== 'record' ? 'page' : undefined}
          onClick={() => { deps.player.stop(); setTab('history'); }}
          disabled={busy}
          title={busy ? '収録中は開けません' : undefined}
        >
          履歴
        </button>
      </nav>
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
