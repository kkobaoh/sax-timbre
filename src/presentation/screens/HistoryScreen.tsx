import { useCallback, useEffect, useState } from 'react';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import type { Recording } from '../../domain/model/recording.ts';
import { WRITTEN_NOTES, type WrittenNote } from '../../domain/music/note.ts';
import { practiceNoteName } from '../../domain/music/noteName.ts';
import { StorageNote } from '../components/StorageNote.tsx';
import { ResultView } from './ResultView.tsx';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

export type HistoryUseCases = {
  list(note?: WrittenNote): Promise<Recording[]>;
  open(id: string): Promise<{ recording: Recording; samples: Float32Array; analysis: AnalysisResult } | null>;
  delete(id: string): Promise<void>;
  exportWav(samples: Float32Array, sampleRate: number, startedAt: Date, note: WrittenNote): Promise<string>;
};

type Props = {
  useCases: HistoryUseCases;
  player: { play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>; stop(): void };
  settingName: (id: string | null) => string;
  styleName: (id: string | null) => string;
  onOpenLab: () => void;
  onOpenLongTones: () => void;
};

type Opened = { recording: Recording; samples: Float32Array; analysis: AnalysisResult | 'pending' | 'failed' };

/** 分析画面の一覧（03 §3.4）。保存した録音を開いて結果を見る */
export function HistoryScreen({ useCases, player, settingName, styleName, onOpenLab, onOpenLongTones }: Props) {
  const [filter, setFilter] = useState<WrittenNote | 'all'>('all');
  const [items, setItems] = useState<Recording[] | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);

  const reload = useCallback(async () => {
    setItems(await useCases.list(filter === 'all' ? undefined : filter));
  }, [filter, useCases]);

  useEffect(() => {
    // 保存場所から一覧を読む
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const open = async (r: Recording) => {
    setOpened({ recording: r, samples: new Float32Array(0), analysis: 'pending' });
    const loaded = await useCases.open(r.id).catch(() => null);
    setOpened(loaded ? { ...loaded } : { recording: r, samples: new Float32Array(0), analysis: 'failed' });
  };

  if (opened) {
    const r = opened.recording;
    return (
      <ResultView
        data={{
          startedAt: new Date(r.createdAt), sampleRate: r.sampleRate, samples: opened.samples, mic: r.mic,
          clipped: r.clipped.any, clippedTakes: r.clipped.takes, dropouts: r.dropouts, reachedLimit: false, targetTakes: r.segmentationParams.targetTakes,
        }}
        header={{ note: r.note, settingName: settingName(r.settingId), styleName: styleName(r.playingStyleId), referencePitchHz: r.referencePitchHz }}
        analysis={opened.analysis}
        saved
        onPlay={(range) => player.play(opened.samples, r.sampleRate, range)}
        onStopPlayback={() => player.stop()}
        onPlaySamples={(s, fs) => player.play(s, fs)}
        onExport={() => useCases.exportWav(opened.samples, r.sampleRate, new Date(r.createdAt), r.note)}
        onBack={() => { player.stop(); setOpened(null); }}
        onDelete={async () => {
          await useCases.delete(r.id);
          setOpened(null);
          await reload();
        }}
      />
    );
  }

  return (
    <>
      <header className={styles.header}>
        <h1>分析</h1>
        <button type="button" className={panel.textButton} onClick={onOpenLab}>検証ラボ</button>
      </header>
      <main className={styles.main}>
        <button type="button" className={panel.secondary} onClick={onOpenLongTones}>ロングトーンの記録</button>
        <h2 className={panel.title}>保存した録音</h2>
        <StorageNote />
        <div className={panel.field}>
          <label htmlFor="hist-note">音で絞り込む</label>
          <select id="hist-note" value={filter} onChange={(e) => setFilter(e.target.value as WrittenNote | 'all')}>
            <option value="all">すべて</option>
            {WRITTEN_NOTES.map((n) => <option key={n} value={n}>{practiceNoteName(n)}</option>)}
          </select>
        </div>
        {items === null ? (
          <p className={panel.note}>読み込み中…</p>
        ) : items.length === 0 ? (
          <p className={styles.placeholder}>保存した録音はまだありません。</p>
        ) : (
          <ul className={panel.choiceList} aria-label="保存した録音">
            {items.map((r) => (
              <li key={r.id} className={panel.historyItem}>
                <button type="button" onClick={() => void open(r)}>
                  <strong>{new Date(r.createdAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>{' '}
                  {practiceNoteName(r.note)}・{r.takes.length}回
                  <br />
                  <span className={panel.note}>{settingName(r.settingId)}・{styleName(r.playingStyleId)}</span>
                  <br />
                  {r.clipped.any && <span className={panel.badge}>音割れ</span>}
                  {r.mic && !r.mic.allOff && <span className={panel.badge}>補正オン</span>}
                  {r.dropouts > 0 && <span className={panel.badge}>途切れ</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
