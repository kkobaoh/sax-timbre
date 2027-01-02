import type { SessionState } from '../hooks/useRecordingSession.ts';
import { micProblem } from '../viewmodels/micProblem.ts';
import practice from '../screens/Practice.module.css';
import { MicDenied } from './MicDenied.tsx';
import panel from './Panel.module.css';
import { TunerReading } from './Tuner.tsx';

type Props = { state: SessionState; a4Hz: number; onTurnOn: () => void; onOpenAnalysis: () => void };

/** マイクがまだ使えないときの案内。使えるときは何も出さない */
export function MicGate({ state, a4Hz, onTurnOn, onOpenAnalysis }: Props) {
  if (state.kind === 'mic-off' || state.kind === 'opening') {
    return (
      <section className={`${panel.panel} ${practice.gate}`} aria-labelledby="mic-off-title">
        <h2 id="mic-off-title" className={panel.title}>マイク</h2>
        <div className={practice.preview} aria-hidden="true"><div className={practice.tunerBody}><TunerReading hz={null} a4Hz={a4Hz} /></div></div>
        <p>チューナーと録音を使うには、マイクをオンにしてください。自動ゲインなどの補正はオフにして開きます。</p>
        <button type="button" className={panel.primary} onClick={onTurnOn} disabled={state.kind === 'opening'}>
          {state.kind === 'opening' ? 'マイクを準備しています…' : 'マイクをオンにする'}
        </button>
      </section>
    );
  }
  if (state.kind === 'mic-denied') return <MicDenied onRetry={onTurnOn} onOpenAnalysis={onOpenAnalysis} />;
  if (state.kind === 'failed') {
    const { cause, action } = micProblem(state.reason);
    return (
      <section className={panel.panel} aria-labelledby="failed-title">
        <h2 id="failed-title" className={panel.title}>マイクを開けませんでした</h2>
        <p role="alert" className={panel.warn}>{cause}</p>
        <p>{action}</p>
        <button type="button" className={panel.primary} onClick={onTurnOn}>もう一度試す</button>
      </section>
    );
  }
  return null;
}
