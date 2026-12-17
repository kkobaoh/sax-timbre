import { useMemo, useState } from 'react';
import type { Preferences } from '../domain/model/preferences.ts';
import { SettingsSheet } from './components/SettingsSheet.tsx';
import { usePreferences, type PreferencesUseCases } from './hooks/usePreferences.ts';
import { useRecordingSession, type RecordingUseCases } from './hooks/useRecordingSession.ts';
import { HistoryScreen } from './screens/HistoryScreen.tsx';
import { RecordScreen } from './screens/RecordScreen.tsx';
import { ResultView } from './screens/ResultView.tsx';
import styles from './App.module.css';

/** 画面が使うユースケース。composition root が組み立てて渡す */
export type AppDependencies = {
  recording: RecordingUseCases;
  preferences: PreferencesUseCases;
};

type Tab = 'record' | 'history';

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
  const tuningOptions = useMemo(
    () => ({ note: prefs.lastNote, referencePitchHz: prefs.referencePitchHz }),
    [prefs.lastNote, prefs.referencePitchHz],
  );
  const session = useRecordingSession(deps.recording, tuningOptions);
  const { state } = session;
  const busy = state.kind === 'capturing' || state.kind === 'stopping';

  const recordTab =
    state.kind === 'result' ? (
      <ResultView
        recording={state.recording}
        tuning={state.tuning}
        onPlay={() => deps.recording.play(state.recording)}
        onStopPlayback={deps.recording.stopPlayback}
        onExport={() => deps.recording.exportWav(state.recording)}
        onRetake={session.backToListening}
      />
    ) : (
      <RecordScreen
        state={state}
        level={session.level}
        realtime={session.realtime}
        prefs={prefs}
        onTurnOn={() => void session.turnOn()}
        onStart={session.start}
        onStop={() => void session.stop()}
        onOpenHistory={() => setTab('history')}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleHarmonics={(v) => void updatePrefs({ showRealtimeHarmonics: v })}
      />
    );

  return (
    <>
      <div className={styles.screen}>{tab === 'record' ? recordTab : <HistoryScreen />}</div>
      <nav aria-label="画面の切り替え" className={styles.nav}>
        <button type="button" aria-current={tab === 'record' ? 'page' : undefined} onClick={() => setTab('record')}>
          録音
        </button>
        <button
          type="button"
          aria-current={tab === 'history' ? 'page' : undefined}
          onClick={() => setTab('history')}
          disabled={busy}
          title={busy ? '収録中は開けません' : undefined}
        >
          履歴
        </button>
      </nav>
      {settingsOpen && (
        <SettingsSheet prefs={prefs} persisted={persisted} onChange={(p) => void updatePrefs(p)} onClose={() => setSettingsOpen(false)} />
      )}
    </>
  );
}
