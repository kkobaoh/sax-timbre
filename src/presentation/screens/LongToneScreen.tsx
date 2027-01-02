import { useEffect, useState } from 'react';
import { MIN_MANUAL_NOTE_SEC, type LongToneNote } from '../../domain/model/longtone.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import panel from '../components/Panel.module.css';
import type { LongToneState } from '../hooks/useLongTone.ts';
import { change, megabytes, noteName, recordSummary, startOptions } from '../viewmodels/longtone.ts';
import styles from './LongTone.module.css';
import practice from './Practice.module.css';
import screen from './Screen.module.css';

type Player = { play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>; stop(): void };

type Props = { longTone: LongToneState; player: Player };

/** ロングトーンの結果と、これまでの記録（15-longtone.md）。始める前と録音中は練習画面 */
export function LongToneScreen({ longTone: l, player, onAgain }: Props & { onAgain: () => void }) {
  if (l.phase === 'records') return <Records longTone={l} />;
  if (l.phase === 'result' && l.result) return <Result longTone={l} player={player} onAgain={onAgain} />;
  return <main className={screen.main}><p role="status">計算しています…</p></main>;
}

function StartSelect({ value, disabled, onChange }: { value: number; disabled?: boolean; onChange: (midi: number) => void }) {
  return (
    <div className={practice.condition}>
      <label htmlFor="lt-start">始めの音</label>
      <select id="lt-start" value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
        {startOptions().map((o) => <option key={o.midi} value={o.midi}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** これまでの記録の一覧（F-43）。マイクは使わない */
function Records({ longTone: l }: { longTone: LongToneState }) {
  const rows = l.records?.map((s) => ({ s, ...recordSummary(s) }));
  return (
    <>
      <header className={screen.header}>
        <h1>これまでの記録</h1>
        <button type="button" className={panel.textButton} onClick={l.leaveRecords}>戻る</button>
      </header>
      <main className={screen.main}>
        {!rows ? <p role="status">読み込み中…</p> : rows.length === 0 ? (
          <p className={screen.placeholder}>ロングトーンの記録はまだありません。</p>
        ) : (
          <>
            <p className={panel.note}>{rows.length}件・合計 {megabytes(rows.reduce((a, r) => a + r.bytes, 0))}。開くと、聴く・直す・WAVで保存する・消すことができます。</p>
            <ul className={panel.choiceList} aria-label="ロングトーンの記録">
              {rows.map(({ s, date, detail, bytes }) => (
                <li key={s.id} className={panel.historyItem}>
                  <button type="button" onClick={() => void l.openRecord(s)}>
                    <strong>{date}</strong><br />
                    <span className={panel.note}>{detail}・{megabytes(bytes)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}

function Result({ longTone: l, player, onAgain }: Props & { onAgain: () => void }) {
  const { session, previous, saveFailed, failedBreaths } = l.result!;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const leave = (then: () => void) => { player.stop(); then(); };
  const rows = session.breaths.flatMap((b, breath) => b.notes.map((note, index) => ({ breath, index, note, audioId: b.audioId })));
  return (
    <>
      <header className={screen.header}>
        <h1>ロングトーンの結果</h1>
        {l.isRecord && <button type="button" className={panel.textButton} onClick={() => leave(l.close)}>閉じる</button>}
      </header>
      <main className={screen.main} aria-busy={l.editing}>
        {l.isRecord && <p className={panel.sub}>{recordSummary(session).date} の記録</p>}
        {saveFailed && <p role="alert" className={panel.warn}>端末に保存できませんでした。空き容量を確かめてください。この画面を閉じると、今回の録音は残りません。</p>}
        {failedBreaths > 0 && <p role="alert" className={panel.warn}>計算できなかった所が{failedBreaths}つあります。</p>}
        {session.dropouts > 0 && <p className={panel.warn}>録音の途切れが{session.dropouts}回ありました。</p>}
        {rows.length === 0 ? (
          <p>音を録れませんでした。1.5秒より長く吹いた音が残ります。</p>
        ) : (
          <>
            <StartSelect value={session.startMidi} disabled={l.editing} onChange={l.changeStart} />
            <p className={panel.note}>音をタップすると、聴き比べと分け方の直しができます。</p>
            <div className={styles.table}>
            <div className={styles.head} aria-hidden="true"><span>前回→今回（セント）</span><span>高さのずれ</span><span>揺れ</span></div>
            <ol className={styles.rows} aria-label="音ごとの結果">
              {rows.map(({ breath, index, note, audioId }) => {
                const prev = note.targetMidi === null ? undefined : previous.get(note.targetMidi);
                const name = noteName(note.targetMidi);
                const key = `${breath}-${note.start}`;
                return (
                  <li key={key}>
                    <button type="button" className={styles.row} aria-expanded={openKey === key} onClick={() => { player.stop(); setOpenKey(openKey === key ? null : key); }}>
                      <span className={styles.rowName}>
                        <strong>{name.letter}</strong> {name.solfege}
                        {note.clipped && <span className={panel.badge}>音割れ</span>}
                      </span>
                      <span className={styles.value} aria-label="高さのずれ">{change(prev?.note.offsetCents ?? null, note.offsetCents)}</span>
                      <span className={styles.value} aria-label="揺れ">{change(prev?.note.sdCents ?? null, note.sdCents, 1)}</span>
                    </button>
                    {openKey === key && (
                      <NoteDetail
                        key={`${key}-${note.end}`} note={note} fs={session.sampleRate} loadPitch={() => l.loadPitch(breath)} busy={l.editing}
                        concert={name.concert} canMerge={index > 0} hasPrevious={prev !== undefined}
                        onPlay={async (which) => {
                          const range = which === 'current' ? note : prev!.note;
                          const audio = await l.audioOf(which === 'current' ? audioId : prev!.audioId);
                          if (audio) await player.play(audio.samples, audio.sampleRate, range);
                        }}
                        onStop={() => player.stop()}
                        onMerge={() => leave(() => l.merge(breath, index))}
                        onSplit={(at) => leave(() => l.split(breath, index, at))}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
            </div>
          </>
        )}
        {rows.length > 0 && (
          <div className={panel.actions}>
            <button type="button" className={panel.secondary} disabled={l.editing} onClick={() => void l.exportWav().then((name) => setExported(`${name} を保存しました（端末の「ダウンロード」）。`), () => setExported('WAVを作れませんでした。'))}>WAVを書き出す</button>
            <button type="button" className={panel.secondary} disabled={l.editing} onClick={() => setConfirming(true)}>この記録を消す</button>
          </div>
        )}
        {exported && <p role="status" className={panel.note}>{exported}</p>}
        {!l.isRecord && (
          <div className={`${panel.actions} ${practice.stick}`}>
            <button type="button" className={panel.primary} disabled={l.editing} onClick={onAgain}>もう一度</button>
            <button type="button" className={panel.secondary} onClick={() => leave(l.close)}>練習に戻る</button>
          </div>
        )}
      </main>
      {confirming && (
        <ConfirmDialog
          title="この記録を消しますか" message="今回の録音と数字を消します。元に戻せません。" confirmLabel="消す" danger
          onConfirm={() => leave(() => void l.remove())} onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}

type Pitch = { midi: (number | null)[]; hop: number; first: number };

type DetailProps = {
  note: LongToneNote;
  fs: number;
  loadPitch: () => Promise<Pitch | null>;
  busy: boolean;
  concert: string;
  canMerge: boolean;
  hasPrevious: boolean;
  onPlay: (which: 'previous' | 'current') => Promise<void>;
  onStop: () => void;
  onMerge: () => void;
  onSplit: (at: number) => void;
};

const CHART = { w: 320, h: 80 };

/** 聴き比べと、分け方の直し */
function NoteDetail({ note, fs, loadPitch, busy, concert, canMerge, hasPrevious, onPlay, onStop, onMerge, onSplit }: DetailProps) {
  const [playing, setPlaying] = useState<'previous' | 'current' | null>(null);
  const [pitch, setPitch] = useState<Pitch | 'loading' | null>('loading');
  // 開いたときに1度だけ読む（直すと key が変わり、作り直される）
  useEffect(() => {
    let alive = true;
    void loadPitch().catch(() => null).then((v) => alive && setPitch(v));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [at, setAt] = useState(Math.round((note.start + note.end) / 2));
  const min = MIN_MANUAL_NOTE_SEC * fs;
  const canSplit = at - note.start >= min && note.end - at >= min;
  const play = async (which: 'previous' | 'current') => {
    setPlaying(which);
    try {
      await onPlay(which);
    } finally {
      setPlaying((now) => (now === which ? null : now));
    }
  };
  const x = (sample: number) => ((sample - note.start) / (note.end - note.start)) * CHART.w;
  const known = pitch === 'loading' ? null : pitch;
  const points = (known?.midi ?? []).flatMap((m, i) => {
    const sample = known!.first + i * known!.hop;
    return m === null || sample < note.start || sample > note.end ? [] : [{ x: x(sample), m }];
  });
  const values = points.map((q) => q.m);
  const mid = values.length ? (Math.min(...values) + Math.max(...values)) / 2 : 0;
  const span = Math.max(1, values.length ? Math.max(...values) - Math.min(...values) : 1) * 1.2;
  const y = (v: number) => CHART.h / 2 - ((v - mid) / span) * CHART.h;
  return (
    <div className={styles.detail}>
      <p className={panel.note}>{concert && `実音 ${concert}。`}前回は、同じ音の1つ前の回の記録です。</p>
      <div className={panel.actions}>
        {(['previous', 'current'] as const).map((w) => playing === w
          ? <button key={w} type="button" className={panel.primary} onClick={onStop}>止める</button>
          : <button key={w} type="button" className={panel.secondary} disabled={w === 'previous' && !hasPrevious} onClick={() => void play(w)}>{w === 'previous' ? '前回を聴く' : '今回を聴く'}</button>)}
      </div>
      {pitch === 'loading' && <p role="status" className={panel.note}>高さの線を計算しています…</p>}
      {known && <svg viewBox={`0 0 ${CHART.w} ${CHART.h}`} className={panel.trace} role="img" aria-label="この音の高さの動き" preserveAspectRatio="none">
        <rect x={x(note.steady.start)} width={Math.max(0, x(note.steady.end) - x(note.steady.start))} y={0} height={CHART.h} className={styles.steady} />
        <polyline points={points.map((q) => `${q.x.toFixed(1)},${y(q.m).toFixed(1)}`).join(' ')} className={panel.line} />
        <line x1={x(at)} x2={x(at)} y1={0} y2={CHART.h} className={styles.cut} />
      </svg>}
      <p className={panel.note}>色の付いた所を数字に使っています。分けたい位置を選んでください（{((at - note.start) / fs).toFixed(1)}秒の所）。</p>
      <input type="range" aria-label="分ける位置" min={note.start} max={note.end} step={Math.round(fs / 20)} value={at} onChange={(e) => setAt(Number(e.target.value))} />
      <div className={panel.actions}>
        <button type="button" className={panel.secondary} disabled={busy || !canMerge} onClick={onMerge}>前の音とつなげる</button>
        <button type="button" className={panel.secondary} disabled={busy || !canSplit} onClick={() => onSplit(at)}>ここで分ける</button>
      </div>
      {!canMerge && <p className={panel.note}>ひと息の最初の音なので、前の音とはつなげられません。</p>}
    </div>
  );
}
