import type { Preferences } from '../../domain/model/preferences.ts';
import { HarmonicBars } from '../components/HarmonicBars.tsx';
import { MicGate } from '../components/MicGate.tsx';
import { Tuner } from '../components/Tuner.tsx';
import type { RealtimeState, SessionState } from '../hooks/useRecordingSession.ts';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

type Props = {
  state: SessionState;
  realtime: RealtimeState;
  prefs: Preferences;
  onTurnOn: () => void;
  onOpenAnalysis: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onToggleHarmonics: (visible: boolean) => void;
};

/** チューナー画面（03 §3.1）：高さと倍音をリアルタイムで見る。録音はしない */
export function TunerScreen({ state, realtime, prefs, onTurnOn, onOpenAnalysis, onOpenSettings, onOpenGuide, onToggleHarmonics }: Props) {
  return (
    <>
      <header className={styles.header}>
        <h1>チューナー</h1>
        <div>
          <button type="button" className={panel.textButton} onClick={onOpenGuide}>使い方</button>
          <button type="button" className={panel.textButton} onClick={onOpenSettings}>設定</button>
        </div>
      </header>
      <main className={styles.main}>
        <MicGate state={state} purpose="チューナーを使う" onTurnOn={onTurnOn} onOpenAnalysis={onOpenAnalysis} />
        {'mic' in state && (
          <>
            <Tuner hz={realtime.hz} a4Hz={prefs.referencePitchHz} trace={realtime.trace} now={realtime.now} />
            <HarmonicBars bars={realtime.harmonics} visible={prefs.showRealtimeHarmonics} onToggle={onToggleHarmonics} />
          </>
        )}
      </main>
    </>
  );
}
