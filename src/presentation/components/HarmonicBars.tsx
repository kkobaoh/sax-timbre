import styles from './Panel.module.css';

type Props = { bars: number[] | null; visible: boolean; onToggle: (visible: boolean) => void };

/** リアルタイム倍音（F-25）。全倍音合計に対する dB、−60 dB で切る */
export function HarmonicBars({ bars, visible, onToggle }: Props) {
  return (
    <section className={styles.panel} aria-labelledby="harm-title">
      <div className={styles.titleRow}>
        <h2 id="harm-title" className={styles.title}>倍音（リアルタイム）</h2>
        <label className={styles.switch}>
          <input type="checkbox" role="switch" checked={!visible} onChange={(e) => onToggle(!e.target.checked)} />
          隠す
        </label>
      </div>
      {visible && (
        bars ? (
          <ul className={styles.bars} aria-label="倍音の大きさ">
            {bars.map((db, i) => (
              <li key={i} aria-label={`第${i + 1}倍音 ${db.toFixed(1)} dB`} data-db={db.toFixed(2)}>
                {/* 棒は番号の上の領域の中で高さを決める（番号の有無で棒の位置がずれないように） */}
                <div className={styles.barArea}>
                  <div className={styles.bar} style={{ height: `${Math.max(0, Math.min(1, (db + 60) / 60)) * 100}%` }} />
                </div>
                <span className={styles.barLabel} aria-hidden="true">{[1, 5, 10, 15].includes(i + 1) ? i + 1 : ''}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.note}>音を吹くと表示されます</p>
        )
      )}
      {visible && <p className={styles.note}>第n倍音、全倍音の合計に対する dB（下限 −60 dB）</p>}
    </section>
  );
}
