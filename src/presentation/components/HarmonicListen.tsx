import { useState } from 'react';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import { reshapeHarmonics, synthesizeHarmonics } from '../../domain/resynthesis/harmonicEdit.ts';
import { initialLevels, listenableTakes, listenView } from '../viewmodels/listen.ts';
import styles from './Panel.module.css';

type Kind = 'original' | 'reshaped' | 'synth';
const KIND_LABEL: Record<Kind, string> = { original: '元の録音', reshaped: '加工した録音（A）', synth: '合成音（B）' };

type Props = {
  analysis: AnalysisResult;
  samples: Float32Array;
  sampleRate: number;
  onPlay: (samples: Float32Array, sampleRate: number) => Promise<void>;
  onStop: () => void;
};

/** 倍音を変えて聴く（13-listen.md、F-30・F-31） */
export function HarmonicListen({ analysis, samples, sampleRate, onPlay, onStop }: Props) {
  const takes = listenableTakes(analysis);
  const [takeIndex, setTakeIndex] = useState(takes[0]?.takeIndex ?? 0);
  const take = takes.find((t) => t.takeIndex === takeIndex) ?? takes[0];
  const [levels, setLevels] = useState<number[]>(() => (take ? initialLevels(take) : []));
  const [playing, setPlaying] = useState<Kind | null>(null);
  const [open, setOpen] = useState(false);
  const view = take ? listenView(take, levels) : null;
  if (!take || !view) return null;

  const segment = () => samples.subarray(take.take.start, take.take.end);
  const render = (kind: Kind): Float32Array => {
    if (kind === 'original') return segment();
    if (kind === 'reshaped') return reshapeHarmonics(segment(), sampleRate, take.f0Hz!, view.gainsDb);
    return synthesizeHarmonics({ f0: take.f0Hz!, fs: sampleRate, levelsDb: levels, rmsDbfs: take.meanLevelDbfs });
  };

  const play = async (kind: Kind) => {
    if (playing === kind) return onStop();
    setPlaying(kind);
    try {
      await onPlay(render(kind), sampleRate);
    } finally {
      // 別の音を鳴らし始めたときは、そちらの表示を残す
      setPlaying((p) => (p === kind ? null : p));
    }
  };

  const chooseTake = (i: number) => {
    onStop();
    const t = takes.find((x) => x.takeIndex === i);
    setTakeIndex(i);
    if (t) setLevels(initialLevels(t));
  };

  return (
    <section className={styles.panel} aria-labelledby="result-listen">
      <h2 id="result-listen" className={styles.title}>
        <button type="button" className={styles.foldButton} aria-expanded={open} onClick={() => setOpen(!open)}>倍音を変えて聴く</button>
      </h2>
      {open && <>
      <p className={styles.note}>倍音ごとの大きさを変えて、録音を加工した音（A）と、倍音だけから作った音（B）を聴けます。保存はしません。</p>
      {takes.length > 1 && (
        <div className={styles.field}>
          <label htmlFor="listen-take">元にするテイク</label>
          <select id="listen-take" value={take.takeIndex} onChange={(e) => chooseTake(Number(e.target.value))}>
            {takes.map((t) => <option key={t.takeIndex} value={t.takeIndex}>{t.takeIndex + 1}回目</option>)}
          </select>
        </div>
      )}
      <ul className={styles.sliders} aria-label="倍音の大きさ">
        {view.rows.map((r) => (
          <li key={r.n}>
            <label htmlFor={`listen-h${r.n}`}>第{r.n}倍音</label>
            <input
              id={`listen-h${r.n}`}
              type="range"
              min={-60}
              max={0}
              step={1}
              value={r.value}
              aria-valuetext={r.text}
              onChange={(e) => setLevels((ls) => ls.map((v, i) => (i === r.n - 1 ? Number(e.target.value) : v)))}
            />
            <span className={styles.sliderValue}>
              {r.text}
              {r.original && <span className={styles.sliderOriginal}>{r.original}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p aria-label="明るさ（元と変更後）" className={styles.sub}>明るさ：元 {view.brightness.original} → 変更後 {view.brightness.edited}</p>
      {view.limitNote && <p className={styles.note}>{view.limitNote}</p>}
      <button type="button" className={styles.textButton} disabled={!view.changed} onClick={() => setLevels(initialLevels(take))}>元に戻す</button>
      <div className={styles.listenActions}>
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
          <button key={k} type="button" className={styles.secondary} onClick={() => void play(k)}>
            {playing === k ? '止める' : KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <p role="status" className={styles.note}>{playing ? `再生中：${KIND_LABEL[playing]}` : ''}</p>
      </>}
    </section>
  );
}
