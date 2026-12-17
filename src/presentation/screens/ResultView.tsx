import { useState } from 'react';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import { LevelChart } from '../components/LevelChart.tsx';
import { micStatusView } from '../viewmodels/micStatus.ts';
import { formatSeconds } from '../viewmodels/format.ts';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

type Props = {
  recording: CapturedRecording;
  onPlay: () => Promise<void>;
  onStopPlayback: () => void;
  onExport: () => Promise<string>;
  onRetake: () => void;
};

/** R1版の結果画面（03-screens.md §3.2） */
export function ResultView({ recording: r, onPlay, onStopPlayback, onExport, onRetake }: Props) {
  const [playing, setPlaying] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const duration = r.samples.length / r.sampleRate;
  const mic = micStatusView(r.mic);

  const togglePlay = async () => {
    if (playing) return onStopPlayback();
    setPlaying(true);
    try {
      await onPlay();
    } finally {
      setPlaying(false);
    }
  };

  return (
    <>
      <header className={styles.header}>
        <h1>結果</h1>
      </header>
      <main className={styles.main}>
        <p className={panel.sub}>{r.startedAt.toLocaleString('ja-JP')}</p>
        {r.reachedLimit && <p role="status" className={panel.warn}>上限の60秒に達したため、自動で止めました。</p>}
        {r.clipped && <p role="alert" className={panel.warn}>音割れがありました。少し離すか弱く吹いて録り直してください。</p>}
        {r.dropouts > 0 && <p role="alert" className={panel.warn}>録音が{r.dropouts}回途切れました。録り直してください。</p>}
        {mic.warning && <p role="alert" className={panel.warn}>{mic.warning}</p>}

        <section className={panel.panel} aria-labelledby="result-level">
          <h2 id="result-level" className={panel.title}>音量の時間変化</h2>
          <LevelChart track={r.levelTrack} duration={duration} />
        </section>

        <section className={panel.panel} aria-labelledby="result-info">
          <h2 id="result-info" className={panel.title}>録音の情報</h2>
          <table className={panel.info}>
            <tbody>
              <tr><th scope="row">長さ</th><td>{formatSeconds(duration)}</td></tr>
              <tr><th scope="row">サンプルレート</th><td>{r.sampleRate} Hz</td></tr>
              <tr><th scope="row">音割れ</th><td>{r.clipped ? 'あり' : 'なし'}</td></tr>
              <tr><th scope="row">途切れ</th><td>{r.dropouts > 0 ? `あり（${r.dropouts}回）` : 'なし'}</td></tr>
              {mic.rows.map((m) => (
                <tr key={m.key}><th scope="row">{m.label}</th><td>{m.text}</td></tr>
              ))}
              {r.mic.actual.deviceLabel && <tr><th scope="row">マイク</th><td>{r.mic.actual.deviceLabel}</td></tr>}
            </tbody>
          </table>
        </section>

        <div className={panel.actions}>
          <button type="button" className={panel.secondary} onClick={() => void togglePlay()}>
            {playing ? '再生を止める' : '再生'}
          </button>
          <button type="button" className={panel.secondary} onClick={() => void onExport().then(setExported)}>
            WAVを書き出す
          </button>
        </div>
        {exported && <p role="status" className={panel.note}>{exported} を保存しました（端末の「ダウンロード」）。</p>}
        <p className={panel.note}>この録音はまだ保存されません（保存はこの後のリリースで追加します）。</p>
        <button type="button" className={panel.primary} onClick={onRetake}>録り直す</button>
      </main>
    </>
  );
}
