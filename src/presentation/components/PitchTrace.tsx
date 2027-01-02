import { recentTrace } from '../viewmodels/tuner.ts';
import styles from './Panel.module.css';

type Props = { a4Hz: number; trace: { t: number; hz: number | null }[]; now: number };

/** 直近5秒の高さ（F-21）。最も近い半音からのずれ */
export function PitchTrace({ a4Hz, trace, now }: Props) {
  const W = 360, H = 56;
  const segments: string[] = [];
  let cur: string[] = [];
  for (const p of recentTrace(trace, now, a4Hz)) {
    if (p.cents === null) {
      if (cur.length) segments.push(cur.join(' '));
      cur = [];
    } else cur.push(`${((p.t / 5) * W).toFixed(1)},${(H / 2 - (Math.max(-50, Math.min(50, p.cents)) / 50) * (H / 2)).toFixed(1)}`);
  }
  if (cur.length) segments.push(cur.join(' '));
  return (
    <section className={styles.panel} aria-labelledby="trace-title">
      <h2 id="trace-title" className={styles.title}>直近5秒の高さ</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.trace} role="img" aria-label="直近5秒の高さ" preserveAspectRatio="none">
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} className={styles.grid} />
        {segments.map((s, i) => <polyline key={i} points={s} className={styles.line} />)}
      </svg>
      <p className={styles.note}>縦：−50〜+50 セント・基準 A={a4Hz} Hz</p>
    </section>
  );
}
