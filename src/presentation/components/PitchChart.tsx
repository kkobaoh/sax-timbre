import styles from './Panel.module.css';

/** 高さの軌跡（収録全体、0＝目標の高さ）。±50セントで切る */
export function PitchChart({ cents, hopSeconds, label = '高さの軌跡のグラフ' }: { cents: (number | null)[]; hopSeconds: number; label?: string }) {
  const W = 360, H = 96;
  const duration = Math.max(hopSeconds, cents.length * hopSeconds);
  const x = (i: number) => ((i * hopSeconds) / duration) * W;
  const y = (c: number) => H / 2 - (Math.max(-50, Math.min(50, c)) / 50) * (H / 2);
  const segments: string[] = [];
  let cur: string[] = [];
  cents.forEach((c, i) => {
    if (c === null) {
      if (cur.length > 1) segments.push(cur.join(' '));
      cur = [];
    } else cur.push(`${x(i).toFixed(1)},${y(c).toFixed(1)}`);
  });
  if (cur.length > 1) segments.push(cur.join(' '));
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
        {[-25, 0, 25].map((c) => <line key={c} x1={0} x2={W} y1={y(c)} y2={y(c)} className={styles.grid} />)}
        {segments.map((s, i) => <polyline key={i} points={s} className={styles.line} />)}
      </svg>
      <figcaption className={styles.note}>縦：−50〜+50 セント（0＝目標の高さ）、横：0〜{duration.toFixed(1)} 秒</figcaption>
    </figure>
  );
}
