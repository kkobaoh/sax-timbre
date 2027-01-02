import { BEATS_PER_BAR_OPTIONS, clampTempo, TEMPO_RANGE } from '../../domain/metronome/metronome.ts';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import practice from '../screens/Practice.module.css';
import { Sheet } from './SelectionSheets.tsx';
import styles from './Panel.module.css';

/** 拍の表示：今の拍を光らせる */
export function BeatDots({ m, className = styles.beatDots }: { m: MetronomeState; className?: string }) {
  const n = m.settings.beatsPerBar;
  const current = m.running && m.beat ? m.beat.beatInBar : -1;
  return (
    <ol className={className} aria-label="拍">
      {Array.from({ length: n }, (_, i) => (
        // 拍子「なし」は点が1つだけなので、毎拍作り直して光り直させる
        <li key={n === 1 ? `beat${m.count}` : i} aria-current={current === i ? 'step' : undefined} data-accent={n > 1 && i === 0 ? 'true' : undefined}>
          <span className={styles.visuallyHidden}>{i + 1}拍目</span>
        </li>
      ))}
    </ol>
  );
}

/** 練習画面のメトロノーム（14-metronome.md、F-32） */
export function MetronomePanel({ m, onOpenDetail }: { m: MetronomeState; onOpenDetail: () => void }) {
  const s = m.settings;
  return (
    <section className={`${styles.panel} ${practice.metronome}`} aria-label="メトロノーム" data-count={m.count}>
      <div className={`${styles.titleRow} ${practice.top}`}>
        <BeatDots m={m} />
        <button type="button" className={styles.textButton} onClick={onOpenDetail}>拍子・音量</button>
      </div>
      <div className={practice.tempo}>
        <button type="button" className={styles.stepButton} aria-label="テンポを1下げる" onClick={() => m.change({ bpm: clampTempo(s.bpm - 1) })}>−</button>
        <div className={practice.bpm}><strong aria-label="テンポ">{s.bpm}</strong><span>BPM</span></div>
        <button type="button" className={styles.stepButton} aria-label="テンポを1上げる" onClick={() => m.change({ bpm: clampTempo(s.bpm + 1) })}>＋</button>
        <button type="button" className={`${m.running ? styles.secondary : styles.primary} ${practice.toggle}`} aria-label={m.running ? 'メトロノームを止める' : 'メトロノームを鳴らす'} onClick={() => void m.toggle()}>
          {m.running ? '止める' : '鳴らす'}
        </button>
      </div>
    </section>
  );
}

/** 「拍子・音量」のシート */
export function MetronomeSheet({ m, onClose }: { m: MetronomeState; onClose: () => void }) {
  const s = m.settings;
  return (
    <Sheet title="拍子・音量" onClose={onClose}>
      <div className={styles.field}>
        <label htmlFor="metronome-beats">拍子（強拍の間隔）</label>
        <select id="metronome-beats" value={s.beatsPerBar} onChange={(e) => m.change({ beatsPerBar: Number(e.target.value) })}>
          {BEATS_PER_BAR_OPTIONS.map((n) => <option key={n} value={n}>{n === 1 ? 'なし' : `${n}拍子`}</option>)}
        </select>
      </div>
      <div className={styles.metronomeMoreBody}>
        <div className={styles.titleRow}>
          <label htmlFor="metronome-tempo">テンポ {s.bpm} BPM</label>
          <button type="button" className={styles.secondary} onClick={m.tap}>タップ</button>
        </div>
        <input
          id="metronome-tempo" type="range" aria-label="テンポのスライダー" min={TEMPO_RANGE.min} max={TEMPO_RANGE.max} step={1} value={s.bpm}
          onChange={(e) => m.change({ bpm: clampTempo(Number(e.target.value)) })}
        />
        <label htmlFor="metronome-volume">音量 {Math.round(s.volume * 100)}%</label>
        <input id="metronome-volume" type="range" min={0} max={100} step={5} value={Math.round(s.volume * 100)} onChange={(e) => m.change({ volume: Number(e.target.value) / 100 })} />
      </div>
      <label className={styles.switchRow}>
        録音中も音を鳴らす
        <input type="checkbox" role="switch" checked={s.soundWhileRecording} onChange={(e) => m.change({ soundWhileRecording: e.target.checked })} />
      </label>
      <p className={styles.note}>
        {s.soundWhileRecording
          ? '録音中も鳴らします。マイクに入ったメトロノームの音は、録音とチューナーから自動で取り除きます。'
          : '録音中は音を止め、拍の光だけ続けます。'}
      </p>
    </Sheet>
  );
}

/** 分析を見ているときに、鳴っていれば出す小さな帯 */
export function MetronomeStrip({ m }: { m: MetronomeState }) {
  if (!m.running) return null;
  return (
    <div className={styles.metronomeStrip} role="region" aria-label="鳴っているメトロノーム" data-count={m.count} data-sound={m.muted ? 'muted' : 'on'}>
      <BeatDots m={m} />
      <span>{m.settings.bpm} BPM</span>
      <button type="button" className={styles.textButton} aria-label="メトロノームを止める" onClick={m.stop}>止める</button>
    </div>
  );
}
