import { useState } from 'react';
import { useRecordingSession, type RecordingUseCases } from './hooks/useRecordingSession.ts';
import { HistoryScreen } from './screens/HistoryScreen.tsx';
import { RecordScreen } from './screens/RecordScreen.tsx';
import { ResultView } from './screens/ResultView.tsx';
import styles from './App.module.css';

/** 画面が使うユースケース。composition root が組み立てて渡す */
export type AppDependencies = {
  recording: RecordingUseCases;
};

type Tab = 'record' | 'history';

export function App({ deps }: { deps: AppDependencies }) {
  const [tab, setTab] = useState<Tab>('record');
  const session = useRecordingSession(deps.recording);
  const { state } = session;
  const busy = state.kind === 'capturing' || state.kind === 'stopping';

  const recordTab =
    state.kind === 'result' ? (
      <ResultView
        recording={state.recording}
        onPlay={() => deps.recording.play(state.recording)}
        onStopPlayback={deps.recording.stopPlayback}
        onExport={() => deps.recording.exportWav(state.recording)}
        onRetake={session.backToListening}
      />
    ) : (
      <RecordScreen
        state={state}
        level={session.level}
        onTurnOn={() => void session.turnOn()}
        onStart={session.start}
        onStop={() => void session.stop()}
        onOpenHistory={() => setTab('history')}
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
    </>
  );
}
