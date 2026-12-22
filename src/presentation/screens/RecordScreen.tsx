import type { LevelReading } from '../../application/usecases/recorder.ts';
import { MAX_CAPTURE_SECONDS } from '../../domain/model/capture.ts';
import type { Preferences } from '../../domain/model/preferences.ts';
import { practiceNoteLabel, practiceNoteName } from '../../domain/music/noteName.ts';
import { HarmonicBars } from '../components/HarmonicBars.tsx';
import { LevelMeter } from '../components/LevelMeter.tsx';
import { MicDenied } from '../components/MicDenied.tsx';
import { MetronomePanel } from '../components/MetronomePanel.tsx';
import { MicStatus } from '../components/MicStatus.tsx';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import { Tuner } from '../components/Tuner.tsx';
import type { RealtimeState, SessionState } from '../hooks/useRecordingSession.ts';
import { formatClock } from '../viewmodels/format.ts';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

type Props = {
  state: SessionState;
  level: LevelReading | null;
  realtime: RealtimeState;
  prefs: Preferences;
  settingName: string;
  styleName: string;
  onTurnOn: () => void;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenSheet: (sheet: 'note' | 'setting' | 'style') => void;
  onToggleHarmonics: (visible: boolean) => void;
  metronome: MetronomeState;
};

/** 録音画面（03-screens.md §3.1） */
export function RecordScreen(p: Props) {
  const { state, level, realtime, prefs } = p;
  const capturing = state.kind === 'capturing' || state.kind === 'stopping';
  const takes = state.kind === 'capturing' ? state.takes : null;
  const target = takes?.target ?? 3;
  return (
    <>
      <header className={styles.header}>
        <h1>録音</h1>
        {capturing ? (
          <span className={styles.headerSub}>
            収録中 {formatClock(state.kind === 'capturing' ? state.seconds : 0)} / 上限 {formatClock(MAX_CAPTURE_SECONDS)}
          </span>
        ) : (
          <button type="button" className={panel.textButton} onClick={p.onOpenSettings}>設定</button>
        )}
      </header>
      <main className={styles.main}>
        {capturing ? (
          <p className={panel.sub}>{practiceNoteLabel(prefs.lastNote)}・{p.settingName}・{p.styleName}{'\u3000'}※収録中は変更できません</p>
        ) : (
          <div className={panel.selectRow} aria-label="録音の条件">
            <button type="button" aria-label={`音：${practiceNoteName(prefs.lastNote)}`} onClick={() => p.onOpenSheet('note')}><span>音</span><span>{practiceNoteName(prefs.lastNote)}</span></button>
            <button type="button" aria-label={`セッティング：${p.settingName}`} onClick={() => p.onOpenSheet('setting')}><span>セッティング</span><span>{p.settingName}</span></button>
            <button type="button" aria-label={`吹き方：${p.styleName}`} onClick={() => p.onOpenSheet('style')}><span>吹き方</span><span>{p.styleName}</span></button>
          </div>
        )}

        {/* 収録中は「取れた回数」を先に見せるため、メトロノームはその下に置く */}
        {!capturing && <MetronomePanel m={p.metronome} />}

        {(state.kind === 'mic-off' || state.kind === 'opening') && (
          <section className={panel.panel} aria-labelledby="mic-off-title">
            <h2 id="mic-off-title" className={panel.title}>マイク</h2>
            <p>録音するには、マイクをオンにしてください。自動ゲインなどの補正はオフにして開きます。</p>
            <button type="button" className={panel.primary} onClick={p.onTurnOn} disabled={state.kind === 'opening'}>
              {state.kind === 'opening' ? 'マイクを準備しています…' : 'マイクをオンにする'}
            </button>
          </section>
        )}

        {state.kind === 'mic-denied' && <MicDenied onRetry={p.onTurnOn} onOpenHistory={p.onOpenHistory} />}

        {state.kind === 'failed' && (
          <section className={panel.panel} aria-labelledby="failed-title">
            <h2 id="failed-title" className={panel.title}>マイクを開けませんでした</h2>
            <p role="alert" className={panel.warn}>{state.message}</p>
            <button type="button" className={panel.primary} onClick={p.onTurnOn}>もう一度試す</button>
          </section>
        )}

        {(state.kind === 'listening' || capturing) && (
          <>
            {capturing && (
              <section className={panel.panel} aria-labelledby="takes-title">
                <div className={panel.titleRow}>
                  <h2 id="takes-title" className={panel.title}>取れた回数</h2>
                  <strong aria-label="取れた回数" className={panel.big}>{takes?.counted.length ?? 0}/{target}</strong>
                </div>
                <ul className={panel.takeList}>
                  {takes?.counted.map((t, i) => (
                    <li key={i}><span>{i + 1}回目</span><span>{((t.end - t.start) / state.sampleRate).toFixed(1)}秒 取れた</span></li>
                  ))}
                  {takes?.current && (
                    <li><span>{takes.counted.length + 1}回目</span><span>{takes.current.seconds.toFixed(1)}秒 吹いています</span></li>
                  )}
                  {takes?.lastTooShort && !takes.current && (
                    <li><span>—</span><span>{((takes.lastTooShort.end - takes.lastTooShort.start) / state.sampleRate).toFixed(1)}秒 短すぎます（数えません）</span></li>
                  )}
                </ul>
                <p className={panel.note}>3秒を超えると数えます。{target}回目が終わると自動で止まります。</p>
              </section>
            )}
            {capturing && <MetronomePanel m={p.metronome} />}
            <Tuner hz={realtime.hz} a4Hz={prefs.referencePitchHz} trace={realtime.trace} now={realtime.now} />
            {!capturing && <HarmonicBars bars={realtime.harmonics} visible={prefs.showRealtimeHarmonics} onToggle={p.onToggleHarmonics} />}
            {capturing && prefs.showRealtimeHarmonics && <HarmonicBars bars={realtime.harmonics} visible onToggle={p.onToggleHarmonics} />}
            <LevelMeter level={level} />
            <MicStatus mic={state.mic} />
            {!capturing && <p className={panel.note}>約5秒のロングトーンを3回。サンプルレート {state.sampleRate} Hz</p>}
            <div className={styles.recordBar}>
              {state.kind === 'listening' ? (
                <button type="button" className={panel.record} onClick={p.onStart}>録音を始める</button>
              ) : (
                <div className={panel.actions}>
                  <button type="button" className={panel.secondary} onClick={p.onCancel} disabled={state.kind === 'stopping'}>中止</button>
                  <button type="button" className={panel.stop} onClick={p.onStop} disabled={state.kind === 'stopping'}>停止</button>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
