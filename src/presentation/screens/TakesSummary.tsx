import { useState } from 'react';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import { practiceNoteName } from '../../domain/music/noteName.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import panel from '../components/Panel.module.css';
import { fmt, resultWarnings, type ResultData } from '../viewmodels/result.ts';
import { signed } from '../viewmodels/tuner.ts';
import styles from './Practice.module.css';
import screen from './Screen.module.css';

type Props = {
  data: ResultData;
  note: WrittenNote;
  analysis: AnalysisResult | 'pending' | 'failed';
  saved: boolean;
  onPlay: (range: { start: number; end: number }) => Promise<void>;
  onStopPlayback: () => void;
  onSave: () => Promise<void>;
  onMore: () => void;
  onAgain: () => void;
  onBack: () => void;
};

/** 「1音を3回」の短い結果（03 §3.1）。全部の結果は分析で見る */
export function TakesSummary({ data: d, note, analysis, saved, onPlay, onStopPlayback, onSave, onMore, onAgain, onBack }: Props) {
  const [playing, setPlaying] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<'again' | 'back' | null>(null);
  const a = typeof analysis === 'object' ? analysis : null;
  const leave = (kind: 'again' | 'back') => (kind === 'again' ? onAgain() : onBack());
  const play = async (i: number, range: { start: number; end: number }) => {
    if (playing === i) return onStopPlayback();
    setPlaying(i);
    try {
      await onPlay(range);
    } finally {
      setPlaying((now) => (now === i ? null : now));
    }
  };
  return (
    <>
      <header className={screen.header}><h1>録音の結果</h1></header>
      <main className={screen.main}>
        <section className={panel.panel} aria-label="まとめ">
          <p className={styles.lead}>{note}（{practiceNoteName(note)}）{a && a.takes.length > 0 ? `を${a.takes.length}回録音しました` : 'を録音しました'}</p>
          <p role="status" className={panel.note}>
            {analysis === 'pending' ? '区切りと指標を計算しています…' : saved ? '保存しました。分析の一覧から開けます。' : 'まだ保存していません。'}
          </p>
        </section>
        {analysis === 'failed' && <p role="alert" className={panel.warn}>解析できませんでした。</p>}
        {analysis !== 'pending' && resultWarnings(d, a).map((w) => <p key={w} role="alert" className={panel.warn}>{w}</p>)}
        {a && a.takes.length > 0 && (
          <section className={panel.panel} aria-label="回ごとの結果">
            <div className={`${styles.row} ${styles.head}`}><span>タップで聴く</span><span>高さのずれ</span><span>揺れ</span></div>
            <ol className={styles.rows}>
              {a.takes.map((t, i) => (
                <li key={i}>
                  <button type="button" className={styles.row} aria-pressed={playing === i} onClick={() => void play(i, t.take)}>
                    <span><strong>{i + 1}回目</strong> {playing === i ? '止める' : `${((t.take.end - t.take.start) / d.sampleRate).toFixed(1)}秒`}</span>
                    <em>{t.pitchOffsetCents === null ? '—' : signed(t.pitchOffsetCents)}</em>
                    <em>{fmt(t.pitchSdCents, 1)}</em>
                  </button>
                </li>
              ))}
            </ol>
            <p className={panel.note}>数字はセントです。</p>
          </section>
        )}
        <div className={panel.actions}>
          {!saved && <button type="button" className={panel.secondary} disabled={analysis === 'pending'} onClick={() => void onSave()}>保存する</button>}
          <button type="button" className={panel.secondary} onClick={onMore}>詳しく見る</button>
        </div>
        <div className={`${panel.actions} ${styles.stick}`}>
          <button type="button" className={panel.primary} onClick={() => (saved ? leave('again') : setConfirm('again'))}>もう一度</button>
          <button type="button" className={panel.secondary} onClick={() => (saved ? leave('back') : setConfirm('back'))}>練習に戻る</button>
        </div>
      </main>
      {confirm && (
        <ConfirmDialog
          title="保存していません" message="この録音はまだ保存していません。保存せずに離れると、録音と結果は消えます。"
          confirmLabel={confirm === 'again' ? '保存せずにもう一度' : '保存せずに戻る'} danger
          onCancel={() => setConfirm(null)} onConfirm={() => leave(confirm)}
        />
      )}
    </>
  );
}
