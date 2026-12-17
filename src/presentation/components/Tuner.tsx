import { recentTrace, tunerView } from '../viewmodels/tuner.ts';
import styles from './Panel.module.css';

type Props = { hz: number | null; a4Hz: number; trace: { t: number; hz: number | null }[]; now: number };

/** チューナー（F-21、モックアップ「録音（待機中）」） */
export function Tuner({ hz, a4Hz, trace, now }: Props) {
  const v = tunerView(hz, a4Hz);
  const pts = recentTrace(trace, now, a4Hz);
  const W = 360, H = 56;
  const x = (t: number) => (t / 5) * W;
  const y = (c: number) => H / 2 - (Math.max(-50, Math.min(50, c)) / 50) * (H / 2);
  const segments: string[] = [];
  let cur: string[] = [];
  for (const p of pts) {
    if (p.cents === null) {
      if (cur.length) segments.push(cur.join(' '));
      cur = [];
    } else cur.push(`${x(p.t).toFixed(1)},${y(p.cents).toFixed(1)}`);
  }
  if (cur.length) segments.push(cur.join(' '));

  return (
    <section className={styles.panel} aria-labelledby="tuner-title">
      <h2 id="tuner-title" className={styles.title}>チューナー</h2>
      {v.kind === 'silent' ? (
        <p className={styles.tunerSilent} role="status" aria-label="チューナーの表示">— 音を吹くと表示されます</p>
      ) : (
        <div className={styles.tunerRow} role="status" aria-label="チューナーの表示">
          <div>
            <div className={styles.tunerNote}>{v.solfege}</div>
            <div className={styles.sub}>{v.written}{'\u3000'}実音 {v.concert}</div>
          </div>
          <div className={styles.tunerRight}>
            <div className={styles.tunerCents}>{v.centsText}</div>
            <div className={v.judgement === 'in-tune' ? styles.ok : styles.tunerOff}>{v.judgementText}</div>
          </div>
        </div>
      )}
      <div className={styles.needleScale} aria-hidden="true">
        <span>低い</span><span>−50</span><span>0</span><span>+50</span><span>高い</span>
        {v.kind === 'note' && <div className={styles.needle} style={{ left: `${v.needle * 100}%` }} />}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.trace} role="img" aria-label="直近5秒の高さ" preserveAspectRatio="none">
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} className={styles.grid} />
        {segments.map((s, i) => <polyline key={i} points={s} className={styles.line} />)}
      </svg>
      <p className={styles.note}>直近5秒の高さ・基準 A={a4Hz} Hz</p>
    </section>
  );
}
