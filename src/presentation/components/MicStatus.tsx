import type { MicSettings } from '../../domain/model/mic.ts';
import { micStatusView } from '../viewmodels/micStatus.ts';
import styles from './Panel.module.css';

export function MicStatus({ mic }: { mic: MicSettings }) {
  const view = micStatusView(mic);
  return (
    <section className={styles.panel} aria-labelledby="mic-title">
      <h2 id="mic-title" className={styles.title}>マイク補正</h2>
      <ul className={styles.micList}>
        {view.rows.map((r) => (
          <li key={r.key} className={r.state === 'off' ? undefined : styles.micNotOff}>
            <span>{r.label}</span> <strong>{r.text}</strong>
          </li>
        ))}
      </ul>
      {view.warning && <p role="alert" className={styles.warn}>{view.warning}</p>}
    </section>
  );
}
