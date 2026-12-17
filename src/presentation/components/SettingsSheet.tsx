import { REFERENCE_PITCH_RANGE, type Preferences } from '../../domain/model/preferences.ts';
import styles from './Panel.module.css';

type Props = {
  prefs: Preferences;
  persisted: boolean | null;
  onChange: (patch: Partial<Preferences>) => void;
  onClose: () => void;
};

/** 設定のシート（03 §3.1） */
export function SettingsSheet({ prefs, persisted, onChange, onClose }: Props) {
  const hz = prefs.referencePitchHz;
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="settings-title" className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <div className={styles.titleRow}>
          <h2 id="settings-title" className={styles.sheetTitle}>設定</h2>
          <button type="button" className={styles.textButton} onClick={onClose}>閉じる</button>
        </div>
        <div className={styles.field}>
          <label htmlFor="ref-pitch">基準ピッチ（A4）</label>
          <div className={styles.stepper}>
            <button type="button" aria-label="基準ピッチを下げる" disabled={hz <= REFERENCE_PITCH_RANGE.min} onClick={() => onChange({ referencePitchHz: hz - 1 })}>−</button>
            <select id="ref-pitch" value={hz} onChange={(e) => onChange({ referencePitchHz: Number(e.target.value) })}>
              {Array.from({ length: REFERENCE_PITCH_RANGE.max - REFERENCE_PITCH_RANGE.min + 1 }, (_, i) => REFERENCE_PITCH_RANGE.min + i).map((v) => (
                <option key={v} value={v}>{v} Hz</option>
              ))}
            </select>
            <button type="button" aria-label="基準ピッチを上げる" disabled={hz >= REFERENCE_PITCH_RANGE.max} onClick={() => onChange({ referencePitchHz: hz + 1 })}>＋</button>
          </div>
        </div>
        <label className={styles.switchRow}>
          <span>リアルタイム倍音を表示する</span>
          <input type="checkbox" role="switch" checked={prefs.showRealtimeHarmonics} onChange={(e) => onChange({ showRealtimeHarmonics: e.target.checked })} />
        </label>
        <p className={styles.note}>
          データの保護：{persisted === null ? '確認できません' : persisted ? '端末の容量が少なくなっても消されません' : 'ブラウザが容量不足のときに消すことがあります'}
        </p>
        <p className={styles.note}>録音と結果はこの端末の中にだけ保存し、外部には送りません。</p>
      </div>
    </div>
  );
}
