import { useState, type ReactNode } from 'react';
import type { SettingInput } from '../../application/usecases/library.ts';
import type { PlayingStyle, Setting } from '../../domain/model/recording.ts';
import { WRITTEN_NOTES, type WrittenNote } from '../../domain/music/note.ts';
import { practiceNoteLabel } from '../../domain/music/noteName.ts';
import styles from './Panel.module.css';

/** 下から出るシートの枠 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <div className={styles.titleRow}>
          <h2 className={styles.sheetTitle}>{title}</h2>
          <button type="button" className={styles.textButton} onClick={onClose}>閉じる</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function NoteSheet({ value, enabled, onSelect, onClose }: { value: WrittenNote; enabled: WrittenNote[]; onSelect: (n: WrittenNote) => void; onClose: () => void }) {
  return (
    <Sheet title="音の選択" onClose={onClose}>
      <ul className={styles.choiceList}>
        {WRITTEN_NOTES.map((n) => (
          <li key={n}>
            <button type="button" className={styles.choice} aria-pressed={n === value} disabled={!enabled.includes(n)} onClick={() => { onSelect(n); onClose(); }}>
              {practiceNoteLabel(n)}{!enabled.includes(n) && '（準備中）'}
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.note}>今使えるのは真ん中のソだけです。</p>
    </Sheet>
  );
}

const EMPTY_SETTING: SettingInput = { name: '', mouthpiece: '', reed: { brand: '', strength: '', useCount: 0 }, ligature: '', memo: '' };

export function SettingSheet({ settings, value, onSelect, onSave, onClose }: {
  settings: Setting[]; value: string | null; onSelect: (id: string | null) => void;
  onSave: (input: SettingInput, existing?: Setting) => Promise<Setting>; onClose: () => void;
}) {
  const [editing, setEditing] = useState<{ input: SettingInput; existing?: Setting } | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (editing) {
    const f = editing.input;
    const set = (patch: Partial<SettingInput>) => setEditing({ ...editing, input: { ...f, ...patch } });
    const setReed = (patch: Partial<SettingInput['reed']>) => set({ reed: { ...f.reed, ...patch } });
    return (
      <Sheet title={editing.existing ? 'セッティングの編集' : 'セッティングの登録'} onClose={onClose}>
        <div className={styles.field}><label htmlFor="st-name">名前（必須）</label><input id="st-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="例：V16 + 3番" /></div>
        <div className={styles.field}><label htmlFor="st-mp">マウスピース</label><input id="st-mp" value={f.mouthpiece} onChange={(e) => set({ mouthpiece: e.target.value })} /></div>
        <div className={styles.formGrid}>
          <div className={styles.field}><label htmlFor="st-brand">リードの銘柄</label><input id="st-brand" value={f.reed.brand} onChange={(e) => setReed({ brand: e.target.value })} /></div>
          <div className={styles.field}><label htmlFor="st-strength">番手</label><input id="st-strength" value={f.reed.strength} onChange={(e) => setReed({ strength: e.target.value })} /></div>
          <div className={styles.field}><label htmlFor="st-count">リードの使用回数</label><input id="st-count" type="number" min={0} value={f.reed.useCount} onChange={(e) => setReed({ useCount: Math.max(0, Number(e.target.value) || 0) })} /></div>
          <div className={styles.field}><label htmlFor="st-lig">リガチャー</label><input id="st-lig" value={f.ligature} onChange={(e) => set({ ligature: e.target.value })} /></div>
        </div>
        <div className={styles.field}><label htmlFor="st-memo">メモ</label><textarea id="st-memo" rows={2} value={f.memo} onChange={(e) => set({ memo: e.target.value })} /></div>
        {error && <p role="alert" className={styles.warn}>{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={() => setEditing(null)}>やめる</button>
          <button type="button" className={styles.primary} onClick={() => {
            onSave(f, editing.existing).then((s) => { onSelect(s.id); setEditing(null); setError(null); }, (e: Error) => setError(e.message));
          }}>登録する</button>
        </div>
        <p className={styles.note}>リードの使用回数は自動では増えません。必要に応じて編集してください。</p>
      </Sheet>
    );
  }
  return (
    <Sheet title="セッティング" onClose={onClose}>
      <ul className={styles.choiceList}>
        <li><button type="button" className={styles.choice} aria-pressed={value === null} onClick={() => { onSelect(null); onClose(); }}>指定なし</button></li>
        {settings.map((s) => (
          <li key={s.id}>
            <button type="button" className={styles.choice} aria-pressed={value === s.id} onClick={() => { onSelect(s.id); onClose(); }}>
              {s.name}<br /><span className={styles.note}>{[s.mouthpiece, [s.reed.brand, s.reed.strength].filter(Boolean).join(' '), s.ligature].filter(Boolean).join('・')}</span>
            </button>
            <button type="button" className={styles.secondary} aria-label={`${s.name}を編集`} onClick={() => setEditing({ input: { name: s.name, mouthpiece: s.mouthpiece, reed: s.reed, ligature: s.ligature, memo: s.memo }, existing: s })}>編集</button>
          </li>
        ))}
      </ul>
      <button type="button" className={styles.secondary} onClick={() => setEditing({ input: EMPTY_SETTING })}>新しく登録</button>
    </Sheet>
  );
}

export function PlayingStyleSheet({ styles: list, value, onSelect, onSave, onClose }: {
  styles: PlayingStyle[]; value: string | null; onSelect: (id: string | null) => void;
  onSave: (input: { name: string; memo: string }) => Promise<PlayingStyle>; onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [memo, setMemo] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet title="吹き方" onClose={onClose}>
      <ul className={styles.choiceList}>
        <li><button type="button" className={styles.choice} aria-pressed={value === null} onClick={() => { onSelect(null); onClose(); }}>指定なし</button></li>
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" className={styles.choice} aria-pressed={value === s.id} onClick={() => { onSelect(s.id); onClose(); }}>
              {s.name}{s.memo && <><br /><span className={styles.note}>{s.memo}</span></>}
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.field}><label htmlFor="ps-name">新しい吹き方の名前</label><input id="ps-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="例：A、B、A（休憩後）" /></div>
      <div className={styles.field}><label htmlFor="ps-memo">メモ</label><input id="ps-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="例：下唇の巻き込み 浅い" /></div>
      {error && <p role="alert" className={styles.warn}>{error}</p>}
      <button type="button" className={styles.primary} onClick={() => {
        onSave({ name, memo }).then((s) => { onSelect(s.id); setName(''); setMemo(''); setError(null); }, (e: Error) => setError(e.message));
      }}>吹き方を登録</button>
    </Sheet>
  );
}
