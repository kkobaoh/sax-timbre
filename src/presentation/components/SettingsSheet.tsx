import type { RealtimeState } from '../hooks/useRecordingSession.ts';
import { REFERENCE_PITCH_RANGE, THEMES, type Preferences, type Theme } from '../../domain/model/preferences.ts';
import { HarmonicBars } from './HarmonicBars.tsx';
import { PitchTrace } from './PitchTrace.tsx';
import { Sheet } from './SelectionSheets.tsx';
import practice from '../screens/Practice.module.css';
import styles from './Panel.module.css';

const THEME_LABEL: Record<Theme, string> = { system: '端末に合わせる', light: 'ライト', dark: 'ダーク' };

type Props = {
  prefs: Preferences;
  persisted: boolean | null;
  settingName: string;
  styleName: string;
  /** マイクがオフなら null */
  realtime: RealtimeState | null;
  onChange: (patch: Partial<Preferences>) => void;
  onOpenSetting: () => void;
  onOpenStyle: () => void;
  onClose: () => void;
};

/** 設定のシート（03 §3.1）。ふだん変えないものと、詳しい表示をまとめる */
export function SettingsSheet({ prefs, persisted, settingName, styleName, realtime, onChange, onOpenSetting, onOpenStyle, onClose }: Props) {
  const hz = prefs.referencePitchHz;
  return (
    <Sheet title="設定" onClose={onClose}>
      <div className={styles.rowList}>
        <button type="button" onClick={onOpenSetting}><span>セッティング</span><strong>{settingName}</strong></button>
        <button type="button" onClick={onOpenStyle}><span>吹き方</span><strong>{styleName}</strong></button>
      </div>
      <div className={styles.field}>
        <label htmlFor="ref-pitch">基準の高さ（A4）</label>
        <div className={styles.stepper}>
          <button type="button" aria-label="基準の高さを下げる" disabled={hz <= REFERENCE_PITCH_RANGE.min} onClick={() => onChange({ referencePitchHz: hz - 1 })}>−</button>
          <select id="ref-pitch" value={hz} onChange={(e) => onChange({ referencePitchHz: Number(e.target.value) })}>
            {Array.from({ length: REFERENCE_PITCH_RANGE.max - REFERENCE_PITCH_RANGE.min + 1 }, (_, i) => REFERENCE_PITCH_RANGE.min + i).map((v) => (
              <option key={v} value={v}>{v} Hz</option>
            ))}
          </select>
          <button type="button" aria-label="基準の高さを上げる" disabled={hz >= REFERENCE_PITCH_RANGE.max} onClick={() => onChange({ referencePitchHz: hz + 1 })}>＋</button>
        </div>
      </div>
      <div className={styles.field}>
        <span id="theme-label">テーマ</span>
        <div className={practice.seg} role="group" aria-labelledby="theme-label">
          {THEMES.map((t) => <button key={t} type="button" aria-pressed={prefs.theme === t} onClick={() => onChange({ theme: t })}>{THEME_LABEL[t]}</button>)}
        </div>
      </div>
      {realtime ? (
        <>
          <HarmonicBars bars={realtime.harmonics} visible={prefs.showRealtimeHarmonics} onToggle={(v) => onChange({ showRealtimeHarmonics: v })} />
          <PitchTrace a4Hz={hz} trace={realtime.trace} now={realtime.now} />
        </>
      ) : <p className={styles.note}>マイクをオンにすると、ここに倍音と直近5秒の高さが出ます。</p>}
      <p className={styles.note}>
        データの保護：{persisted === null ? '確認できません' : persisted ? '端末の容量が少なくなっても消されません' : 'ブラウザが容量不足のときに消すことがあります'}
      </p>
      <p className={styles.note}>録音と結果はこの端末の中にだけ保存し、外部には送りません。</p>
    </Sheet>
  );
}
