import type { LevelReading } from '../../application/usecases/recorder.ts';
import { MAX_CAPTURE_SECONDS } from '../../domain/model/capture.ts';
import type { Preferences } from '../../domain/model/preferences.ts';
import { practiceNoteLabel, practiceNoteName } from '../../domain/music/noteName.ts';
import { LevelMeter } from '../components/LevelMeter.tsx';
import { FirstGuide } from '../components/Guide.tsx';
import { MetronomeStrip } from '../components/MetronomePanel.tsx';
import { MicGate } from '../components/MicGate.tsx';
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
  /** 保存済みの結果を閉じて、次の録音の待機に戻る */
  onNext: () => void;
  onOpenAnalysis: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onCloseFirstGuide: () => void;
  onOpenSheet: (sheet: 'note' | 'setting' | 'style') => void;
  metronome: MetronomeState;
  onOpenLongTone: () => void;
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
          <div>
            <button type="button" className={panel.textButton} onClick={p.onOpenGuide}>使い方</button>
            <button type="button" className={panel.textButton} onClick={p.onOpenSettings}>設定</button>
          </div>
        )}
      </header>
      <main className={styles.main}>
        {!prefs.guideSeen && !('mic' in state) && <FirstGuide onClose={p.onCloseFirstGuide} />}
        {capturing ? (
          <p className={panel.sub}>{practiceNoteLabel(prefs.lastNote)}・{p.settingName}・{p.styleName}{'\u3000'}※収録中は変更できません</p>
        ) : (
          <div className={panel.selectRow} aria-label="録音の条件">
            <button type="button" aria-label={`音：${practiceNoteName(prefs.lastNote)}`} onClick={() => p.onOpenSheet('note')}><span>音</span><span>{practiceNoteName(prefs.lastNote)}</span></button>
            <button type="button" aria-label={`セッティング：${p.settingName}`} onClick={() => p.onOpenSheet('setting')}><span>セッティング</span><span>{p.settingName}</span></button>
            <button type="button" aria-label={`吹き方：${p.styleName}`} onClick={() => p.onOpenSheet('style')}><span>吹き方</span><span>{p.styleName}</span></button>
          </div>
        )}

        <MetronomeStrip m={p.metronome} inline />

        <MicGate state={state} purpose="録音する" onTurnOn={p.onTurnOn} onOpenAnalysis={p.onOpenAnalysis} />

        {!capturing && state.kind !== 'result' && (
          <button type="button" className={panel.secondary} onClick={p.onOpenLongTone}>半音ずつ下げるロングトーン</button>
        )}

        {state.kind === 'result' && (
          <section className={panel.panel} aria-labelledby="done-title">
            <h2 id="done-title" className={panel.title}>前の録音</h2>
            <p>{state.saved ? '保存しました。' : 'まだ保存していません。'}結果は「分析」で見られます。{!state.saved && '次の録音の前に、保存するか録り直すかを選んでください。'}</p>
            <button type="button" className={panel.primary} onClick={p.onOpenAnalysis}>結果を見る</button>
            {state.saved && <button type="button" className={panel.secondary} onClick={p.onNext}>次の録音をする</button>}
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
            {capturing && <Tuner hz={realtime.hz} a4Hz={prefs.referencePitchHz} trace={realtime.trace} now={realtime.now} />}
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
