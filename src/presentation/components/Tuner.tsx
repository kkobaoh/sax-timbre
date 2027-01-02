import { tunerView } from '../viewmodels/tuner.ts';
import styles from '../screens/Practice.module.css';

/** チューナーの読み（F-21、03 §3.1）。大きさと並びは、置く場所（待っている時・録音中）の CSS で決める */
export function TunerReading({ hz, a4Hz }: { hz: number | null; a4Hz: number }) {
  const v = tunerView(hz, a4Hz);
  const note = v.kind === 'note' ? v : null;
  return (
    <>
      <div className={styles.reading} role="status" aria-label="チューナーの表示">
        <div>
          <strong aria-label="音名" className={styles.name}>{note?.letter ?? '—'}</strong>
          <span className={styles.sub}>{note && `${note.solfege}\u3000実音 ${note.concert}`}</span>
        </div>
        <div className={styles.right}>
          <div aria-label="ずれ" className={styles.cents}>{note?.centsText ?? '—'}<small>セント</small></div>
          <div aria-label="判定" className={!note ? styles.silent : note.judgement === 'in-tune' ? styles.inTune : styles.off}>{note?.judgementText ?? '音を待っています'}</div>
        </div>
      </div>
      <div className={styles.scale} aria-hidden="true">
        {[0, 25, 75, 100].map((x) => <i key={x} style={{ left: `${x}%` }} />)}
        <i style={{ left: '50%' }} className={styles.center} />
        {note && <b style={{ left: `${note.needle * 100}%` }} />}
        <span>{'\u00a0'}低い</span><span>高い{'\u00a0'}</span>
      </div>
    </>
  );
}
