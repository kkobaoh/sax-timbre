import type { Stat } from '../../domain/model/analysis.ts';
import styles from './Panel.module.css';

/** 音量の形（onset でそろえたテイク平均、0 dB＝最大） */
export function LevelShapeChart({ shape, hopSeconds }: { shape: number[]; hopSeconds: number }) {
  const W = 360, H = 96;
  if (shape.length < 2) return <p className={styles.note}>テイクがないため表示できません。</p>;
  const max = Math.max(...shape);
  const x = (i: number) => (i / (shape.length - 1)) * W;
  const y = (db: number) => H - (Math.max(-40, db - max) + 40) / 40 * H;
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="音量の形のグラフ" preserveAspectRatio="none">
        {[-10, -20, -30].map((d) => <line key={d} x1={0} x2={W} y1={y(max + d)} y2={y(max + d)} className={styles.grid} />)}
        <polyline points={shape.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} className={styles.line} />
      </svg>
      <figcaption className={styles.note}>吹き始めから終わりまで。テイクの平均、縦は最大を0 dBとして −40 dBまで、横は0〜{((shape.length - 1) * hopSeconds).toFixed(1)}秒</figcaption>
    </figure>
  );
}

/** 倍音のバランス（第1〜15、平均±ばらつき） */
export function HarmonicBalanceChart({ stats }: { stats: Stat[] }) {
  const W = 360, H = 120;
  const bw = W / stats.length;
  const y = (db: number) => H - (Math.max(-60, Math.min(0, db)) + 60) / 60 * H;
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label="倍音のバランスのグラフ">
        {stats.map((s, i) => {
          if (!s) return null;
          const top = y(s.mean);
          return (
            <g key={i}>
              <rect x={i * bw + 3} y={top} width={bw - 6} height={H - top} className={styles.barRect} />
              {s.sd !== null && <line x1={i * bw + bw / 2} x2={i * bw + bw / 2} y1={y(s.mean + s.sd)} y2={y(s.mean - s.sd)} className={styles.errBar} />}
              {[0, 4, 9, 14].includes(i) && <text x={i * bw + bw / 2} y={H + 12} textAnchor="middle" className={styles.axisText}>{i + 1}</text>}
            </g>
          );
        })}
      </svg>
      <figcaption className={styles.note}>第n倍音、全倍音の合計に対する dB（−60 dBまで）。線はテイク間のばらつき（±標準偏差）</figcaption>
    </figure>
  );
}

/** 1周期の波形（見るだけ） */
export function PeriodChart({ period }: { period: number[] }) {
  const W = 360, H = 80;
  if (period.length < 2) return <p className={styles.note}>表示できる区間がありません。</p>;
  const m = Math.max(...period.map(Math.abs)) || 1;
  const pts = period.map((v, i) => `${((i / (period.length - 1)) * W).toFixed(1)},${(H / 2 - (v / m) * (H / 2 - 4)).toFixed(1)}`).join(' ');
  return (
    <figure className={styles.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="1周期の波形のグラフ" preserveAspectRatio="none">
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} className={styles.grid} />
        <polyline points={pts} className={styles.line} />
      </svg>
      <figcaption className={styles.note}>判定には使いません（見た目の参考）</figcaption>
    </figure>
  );
}
