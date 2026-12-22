import { BEATS_PER_BAR_OPTIONS, clampTempo, TEMPO_RANGE } from '../../domain/metronome/metronome.ts';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import styles from './Panel.module.css';

/** メトロノーム（14-metronome.md、F-32） */
export function MetronomePanel({ m }: { m: MetronomeState }) {
  const s = m.settings;
  const dots = s.beatsPerBar > 1 ? s.beatsPerBar : 1;
  const current = m.beat ? m.beat.beatInBar : -1;
  return (
    <section className={styles.panel} aria-labelledby="metronome-title" data-count={m.count} data-sound={m.muted ? 'muted' : 'on'}>
      <div className={styles.titleRow}>
        <h2 id="metronome-title" className={styles.title}>メトロノーム</h2>
        <ol className={styles.beatDots} aria-label="拍">
          {Array.from({ length: dots }, (_, i) => (
            <li key={i} aria-current={m.running && current === i ? 'step' : undefined} data-accent={s.beatsPerBar > 1 && i === 0 ? 'true' : undefined}>
              <span className={styles.visuallyHidden}>{i + 1}拍目</span>
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.tempoRow}>
        <button type="button" className={styles.stepButton} aria-label="テンポを1下げる" onClick={() => m.change({ bpm: clampTempo(s.bpm - 1) })}>−</button>
        <div className={styles.tempoValue}>
          <strong aria-label="テンポ" className={styles.big}>{s.bpm}</strong>
          <span className={styles.note}>BPM</span>
        </div>
        <button type="button" className={styles.stepButton} aria-label="テンポを1上げる" onClick={() => m.change({ bpm: clampTempo(s.bpm + 1) })}>＋</button>
        <button type="button" className={styles.secondary} onClick={m.tap}>タップ</button>
      </div>
      <details className={styles.metronomeMore}>
        <summary>テンポのスライダー・拍子・音量</summary>
        <div className={styles.metronomeMoreBody}>
        <input
          type="range" aria-label="テンポのスライダー" min={TEMPO_RANGE.min} max={TEMPO_RANGE.max} step={1} value={s.bpm}
          onChange={(e) => m.change({ bpm: clampTempo(Number(e.target.value)) })}
        />
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label htmlFor="metronome-beats">拍子（強拍の間隔）</label>
            <select id="metronome-beats" value={s.beatsPerBar} onChange={(e) => m.change({ beatsPerBar: Number(e.target.value) })}>
              {BEATS_PER_BAR_OPTIONS.map((n) => <option key={n} value={n}>{n === 1 ? 'なし' : `${n}拍子`}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="metronome-volume">音量 {Math.round(s.volume * 100)}%</label>
            <input id="metronome-volume" type="range" min={0} max={100} step={5} value={Math.round(s.volume * 100)} onChange={(e) => m.change({ volume: Number(e.target.value) / 100 })} />
          </div>
        </div>
        <label className={styles.switchRow}>
          録音中も音を鳴らす
          <input type="checkbox" role="switch" checked={s.soundWhileRecording} onChange={(e) => m.change({ soundWhileRecording: e.target.checked })} />
        </label>
        <p className={styles.note}>
          {s.soundWhileRecording
            ? '録音中も鳴らします。音がマイクに入ると倍音や息の成分の値が乱れるので、イヤホンで聴いてください。'
            : '録音中は音を止め、拍の表示だけ続けます（音がマイクに入ると値が乱れるため）。'}
        </p>
        </div>
      </details>
      {m.running && m.muted && <p role="status" className={styles.ok}>録音中は音を止めています（表示だけ）</p>}
      <button type="button" className={m.running ? styles.secondary : styles.primary} onClick={() => void m.toggle()}>
        {m.running ? 'メトロノームを止める' : 'メトロノームを鳴らす'}
      </button>
    </section>
  );
}

/** 録音画面の外（結果・履歴）で鳴っているときの小さな帯 */
export function MetronomeStrip({ m }: { m: MetronomeState }) {
  if (!m.running) return null;
  return (
    <div className={styles.metronomeStrip} role="region" aria-label="鳴っているメトロノーム">
      <span className={styles.beatDots}><span aria-hidden="true" data-on={m.count % 2 === 0 ? 'a' : 'b'} /></span>
      <span>メトロノーム {m.settings.bpm} BPM</span>
      <button type="button" className={styles.textButton} onClick={m.stop}>止める</button>
    </div>
  );
}
