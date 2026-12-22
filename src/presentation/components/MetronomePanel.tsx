import { BEATS_PER_BAR_OPTIONS, clampTempo, TEMPO_RANGE } from '../../domain/metronome/metronome.ts';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import styles from './Panel.module.css';

/** 拍の表示：今の拍を光らせる */
function BeatDots({ m }: { m: MetronomeState }) {
  const n = m.settings.beatsPerBar;
  const current = m.running && m.beat ? m.beat.beatInBar : -1;
  return (
    <ol className={styles.beatDots} aria-label="拍">
      {Array.from({ length: n }, (_, i) => (
        // 拍子「なし」は点が1つだけなので、毎拍作り直して光り直させる
        <li key={n === 1 ? `beat${m.count}` : i} aria-current={current === i ? 'step' : undefined} data-accent={n > 1 && i === 0 ? 'true' : undefined}>
          <span className={styles.visuallyHidden}>{i + 1}拍目</span>
        </li>
      ))}
    </ol>
  );
}

/** メトロノーム（14-metronome.md、F-32） */
export function MetronomePanel({ m }: { m: MetronomeState }) {
  const s = m.settings;
  return (
    <section className={styles.panel} aria-labelledby="metronome-title" data-count={m.count}>
      <div className={styles.titleRow}>
        <h2 id="metronome-title" className={styles.title}>メトロノーム</h2>
        <BeatDots m={m} />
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
            ? '録音中も鳴らします。マイクに入ったメトロノームの音は、録音とチューナーから自動で取り除きます。取り除けるように、チューナーと録音の画面では高い音に変わります。'
            : '録音中は音を止め、拍の表示だけ続けます。マイクがオンのとき、チューナーと録音の画面では高い音に変わります。'}
        </p>
      </div>
      <button type="button" className={m.running ? styles.secondary : styles.primary} onClick={() => void m.toggle()}>
        {m.running ? 'メトロノームを止める' : 'メトロノームを鳴らす'}
      </button>
    </section>
  );
}

/** メトロノーム画面の外で鳴っているときの小さな帯。録音画面では上のほうに並べる（inline） */
export function MetronomeStrip({ m, inline = false }: { m: MetronomeState; inline?: boolean }) {
  if (!m.running) return null;
  return (
    <div className={inline ? styles.metronomeInline : styles.metronomeStrip} role="region" aria-label="鳴っているメトロノーム" data-count={m.count} data-sound={m.muted ? 'muted' : 'on'} data-click={m.sound}>
      <BeatDots m={m} />
      <span>{m.settings.bpm} BPM{m.muted && '（録音中は音なし）'}</span>
      <button type="button" className={styles.textButton} aria-label="メトロノームを止める" onClick={m.stop}>止める</button>
    </div>
  );
}
