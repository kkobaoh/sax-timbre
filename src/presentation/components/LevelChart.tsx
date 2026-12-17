import styles from './Panel.module.css';

/** 音量の時間変化（R1の結果画面）。−60〜0 dBFS */
export function LevelChart({ track, duration }: { track: { t: number; rmsDb: number }[]; duration: number }) {
  const W = 360;
  const H = 96;
  const x = (t: number) => (duration > 0 ? (t / duration) * W : 0);
  const y = (db: number) => H - (Math.min(0, Math.max(-60, db)) + 60) / 60 * H;
  const points = track.map((p) => `${x(p.t).toFixed(1)},${y(p.rmsDb).toFixed(1)}`).join(' ');
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="音量の時間変化のグラフ" preserveAspectRatio="none">
        {[-20, -40].map((db) => (
          <line key={db} x1={0} x2={W} y1={y(db)} y2={y(db)} className={styles.grid} />
        ))}
        <polyline points={points} className={styles.line} />
      </svg>
      <figcaption className={styles.note}>縦：−60〜0 dBFS、横：0〜{duration.toFixed(1)} 秒</figcaption>
    </figure>
  );
}
