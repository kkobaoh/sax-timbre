import type { LevelReading } from '../../application/usecases/recorder.ts';
import { formatDbfs, meterFraction } from '../viewmodels/format.ts';
import styles from './Panel.module.css';

export function LevelMeter({ level }: { level: LevelReading | null }) {
  const db = level?.rmsDb ?? -120;
  const peakDb = level && level.peak > 0 ? 20 * Math.log10(level.peak) : -120;
  return (
    <section className={styles.panel} aria-labelledby="level-title">
      <h2 id="level-title" className={styles.title}>音量</h2>
      <div className={styles.meterRow}>
        <div className={styles.meter} role="meter" aria-label="音量（RMS）" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(Math.max(-60, db))}>
          <div className={styles.meterFill} style={{ width: `${meterFraction(db) * 100}%` }} />
          <div className={styles.meterPeak} style={{ left: `${meterFraction(peakDb) * 100}%` }} />
        </div>
        <span className={styles.meterValue}>{formatDbfs(db)}</span>
      </div>
      <p role="status" className={level?.clipping ? styles.warn : styles.ok}>
        {level?.clipping ? '音割れしています。少し離すか弱く吹いて録り直してください' : '音割れなし'}
      </p>
    </section>
  );
}
