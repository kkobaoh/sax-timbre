import type { LevelReading } from '../../application/usecases/recorder.ts';
import type { Preferences } from '../../domain/model/preferences.ts';
import { WRITTEN_NOTES, type WrittenNote } from '../../domain/music/note.ts';
import { practiceNoteName } from '../../domain/music/noteName.ts';
import { FirstGuide } from '../components/Guide.tsx';
import { MetronomePanel } from '../components/MetronomePanel.tsx';
import { MicGate } from '../components/MicGate.tsx';
import { TunerReading } from '../components/Tuner.tsx';
import panel from '../components/Panel.module.css';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import type { RealtimeState, SessionState } from '../hooks/useRecordingSession.ts';
import { trialView } from '../viewmodels/headroom.ts';
import { startOptions } from '../viewmodels/longtone.ts';
import { micStatusView } from '../viewmodels/micStatus.ts';
import styles from './Practice.module.css';
import screen from './Screen.module.css';

/** 録り方：1音を3回／半音ずつ下げるロングトーン */
export type RecordMode = 'takes' | 'longtone';
export type PracticeSheet = 'guide' | 'settings' | 'metronome' | 'level';

type Props = {
  state: SessionState;
  level: LevelReading | null;
  realtime: RealtimeState;
  prefs: Preferences;
  metronome: MetronomeState;
  mode: RecordMode;
  onMode: (mode: RecordMode) => void;
  onNote: (note: WrittenNote) => void;
  startMidi: number;
  onStartMidi: (midi: number) => void;
  onTurnOn: () => void;
  onStart: () => void;
  onOpenAnalysis: () => void;
  onOpenSheet: (sheet: PracticeSheet) => void;
  onCloseFirstGuide: () => void;
};

/** 練習画面：チューナー・メトロノーム・録音（03 §3.1） */
export function PracticeScreen(p: Props) {
  const { state, prefs } = p;
  const mic = 'mic' in state ? state.mic : null;
  return (
    <>
      <header className={screen.header}>
        <h1>練習</h1>
        <div>
          <button type="button" className={panel.textButton} onClick={() => p.onOpenSheet('guide')}>使い方</button>
          <button type="button" className={panel.textButton} onClick={() => p.onOpenSheet('settings')}>設定</button>
        </div>
      </header>
      <main className={styles.wait}>
        {!prefs.guideSeen && !mic && <div className={styles.full}><FirstGuide onClose={p.onCloseFirstGuide} /></div>}
        {mic ? (
          <section className={`${styles.tuner} ${styles.left}`} aria-label="チューナー">
            <div className={styles.tunerBody}><TunerReading hz={p.realtime.hz} a4Hz={prefs.referencePitchHz} /></div>
          </section>
        ) : (
          <div className={`${styles.left} ${styles.gateBox}`}><MicGate state={state} a4Hz={prefs.referencePitchHz} onTurnOn={p.onTurnOn} onOpenAnalysis={p.onOpenAnalysis} /></div>
        )}
        <MetronomePanel m={p.metronome} onOpenDetail={() => p.onOpenSheet('metronome')} />
        <RecordPanel {...p} />
      </main>
    </>
  );
}

function RecordPanel({ state, level, prefs, mode, onMode, onNote, startMidi, onStartMidi, onStart, onOpenSheet }: Props) {
  const ready = state.kind === 'listening';
  const trial = trialView(level?.recentPeakDb ?? -120, level?.clipping ?? false);
  const micWarning = 'mic' in state ? micStatusView(state.mic).warning : null;
  const longTone = mode === 'longtone';
  return (
    <section className={`${panel.panel} ${styles.record}`} aria-label="録音">
      <div className={styles.seg} role="group" aria-label="録り方">
        <button type="button" aria-pressed={!longTone} onClick={() => onMode('takes')}>1音を3回</button>
        <button type="button" aria-pressed={longTone} onClick={() => onMode('longtone')}>ロングトーン</button>
      </div>
      <div className={styles.condition}>
        {longTone ? (
          <>
            <label htmlFor="lt-start">始めの音</label>
            <select id="lt-start" value={startMidi} onChange={(e) => onStartMidi(Number(e.target.value))}>
              {startOptions().map((o) => <option key={o.midi} value={o.midi}>{o.label}</option>)}
            </select>
          </>
        ) : (
          <>
            <label htmlFor="take-note">音</label>
            <select id="take-note" value={prefs.lastNote} onChange={(e) => onNote(e.target.value as WrittenNote)}>
              {WRITTEN_NOTES.map((n) => {
                const enabled = prefs.enabledNotes.includes(n);
                return <option key={n} value={n} disabled={!enabled}>{n}（{practiceNoteName(n)}）{!enabled && ' 準備中'}</option>;
              })}
            </select>
          </>
        )}
        {ready && (
          <button type="button" className={panel.textButton} aria-label={`音量とマイク（${trial.label}）`} onClick={() => onOpenSheet('level')}>
            音量 <strong className={trial.tone === 'warn' ? panel.badgeWarn : trial.tone === 'ok' ? panel.badgeOk : panel.badgeNeutral}>{trial.label}</strong>
          </button>
        )}
      </div>
      {ready && level?.clipping && <p role="alert" className={panel.warn}>{trial.detail}</p>}
      {ready && micWarning && <p role="alert" className={panel.warn}>{micWarning}</p>}
      {ready && <p className={`${panel.note} ${styles.hint}`}>
        {longTone ? '始めの音から半音ずつ下げて、つなげて吹きます。終わるまで触らなくて大丈夫です。' : '約5秒のロングトーンを3回。3回とれると自動で止まります。'}
      </p>}
      {ready
        ? <button type="button" className={panel.record} onClick={onStart}>{longTone ? 'ロングトーンを始める' : '録音を始める'}</button>
        : <p className={panel.note}>マイクをオンにすると録音できます。</p>}
    </section>
  );
}
