import type { LevelReading } from '../../application/usecases/recorder.ts';
import type { Preferences } from '../../domain/model/preferences.ts';
import { practiceNoteLabel } from '../../domain/music/noteName.ts';
import { HarmonicBars } from '../components/HarmonicBars.tsx';
import { LevelMeter } from '../components/LevelMeter.tsx';
import { Tuner } from '../components/Tuner.tsx';
import { MicDenied } from '../components/MicDenied.tsx';
import { MicStatus } from '../components/MicStatus.tsx';
import type { RealtimeState, SessionState } from '../hooks/useRecordingSession.ts';
import { formatClock } from '../viewmodels/format.ts';
import { MAX_CAPTURE_SECONDS } from '../../domain/model/capture.ts';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

type Props = {
  state: SessionState;
  level: LevelReading | null;
  realtime: RealtimeState;
  prefs: Preferences;
  onOpenSettings: () => void;
  onToggleHarmonics: (visible: boolean) => void;
  onTurnOn: () => void;
  onStart: () => void;
  onStop: () => void;
  onOpenHistory: () => void;
};

/** 録音画面（03-screens.md §3.1。R1の範囲：メーター、マイク補正、手動の録音） */
export function RecordScreen({ state, level, realtime, prefs, onTurnOn, onStart, onStop, onOpenHistory, onOpenSettings, onToggleHarmonics }: Props) {
  const capturing = state.kind === 'capturing' || state.kind === 'stopping';
  return (
    <>
      <header className={styles.header}>
        <h1>録音</h1>
        {capturing ? (
          <span className={styles.headerSub}>
            収録中 {formatClock(state.kind === 'capturing' ? state.seconds : 0)} / 上限 {formatClock(MAX_CAPTURE_SECONDS)}
          </span>
        ) : (
          <button type="button" className={panel.textButton} onClick={onOpenSettings}>設定</button>
        )}
      </header>
      <main className={styles.main}>
        <p className={panel.sub}>音：{practiceNoteLabel(prefs.lastNote)}{capturing && '\u3000※収録中は変更できません'}</p>
        {(state.kind === 'mic-off' || state.kind === 'opening') && (
          <section className={panel.panel} aria-labelledby="mic-off-title">
            <h2 id="mic-off-title" className={panel.title}>マイク</h2>
            <p>録音するには、マイクをオンにしてください。自動ゲインなどの補正はオフにして開きます。</p>
            <button type="button" className={panel.primary} onClick={onTurnOn} disabled={state.kind === 'opening'}>
              {state.kind === 'opening' ? 'マイクを準備しています…' : 'マイクをオンにする'}
            </button>
          </section>
        )}

        {state.kind === 'mic-denied' && <MicDenied onRetry={onTurnOn} onOpenHistory={onOpenHistory} />}

        {state.kind === 'failed' && (
          <section className={panel.panel} aria-labelledby="failed-title">
            <h2 id="failed-title" className={panel.title}>マイクを開けませんでした</h2>
            <p role="alert" className={panel.warn}>{state.message}</p>
            <button type="button" className={panel.primary} onClick={onTurnOn}>もう一度試す</button>
          </section>
        )}

        {(state.kind === 'listening' || capturing) && (
          <>
            <Tuner hz={realtime.hz} a4Hz={prefs.referencePitchHz} trace={realtime.trace} now={realtime.now} />
            <HarmonicBars bars={realtime.harmonics} visible={prefs.showRealtimeHarmonics} onToggle={onToggleHarmonics} />
            <LevelMeter level={level} />
            <MicStatus mic={state.mic} />
            <p className={panel.note}>サンプルレート {state.sampleRate} Hz</p>
            <div className={styles.recordBar}>
              {state.kind === 'listening' ? (
                <button type="button" className={panel.record} onClick={onStart}>録音を始める</button>
              ) : (
                <button type="button" className={panel.stop} onClick={onStop} disabled={state.kind === 'stopping'}>
                  停止
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
