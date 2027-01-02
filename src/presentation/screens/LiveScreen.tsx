import type { ReactNode } from 'react';
import type { LevelReading } from '../../application/usecases/recorder.ts';
import { MAX_CAPTURE_SECONDS } from '../../domain/model/capture.ts';
import { BeatDots } from '../components/MetronomePanel.tsx';
import { TunerReading } from '../components/Tuner.tsx';
import type { LongToneState } from '../hooks/useLongTone.ts';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import type { RealtimeState, SessionState } from '../hooks/useRecordingSession.ts';
import { formatClock } from '../viewmodels/format.ts';
import { headroomText } from '../viewmodels/headroom.ts';
import styles from './Practice.module.css';

type Common = { metronome: MetronomeState; realtime: RealtimeState; level: LevelReading | null; a4Hz: number };

/** 録音中の画面（03 §3.1）。約1m先から読む。どちらの録り方も同じ並び */
function Live({ metronome: m, realtime, level, a4Hz, clipSeen = false, progress, buttons }: Common & { clipSeen?: boolean; progress: ReactNode; buttons: ReactNode }) {
  const clipping = level?.clipping ?? false;
  const room = headroomText(level?.recentPeakDb ?? -120);
  return (
    <main className={styles.live} aria-label="録音中">
      <div className={styles.liveBody}>
        {m.running ? (
          <div className={styles.beatRow} role="region" aria-label="鳴っているメトロノーム" data-count={m.count} data-sound={m.muted ? 'muted' : 'on'}>
            <BeatDots m={m} className={styles.beats} />
            <span>{m.settings.bpm} BPM<small>{m.muted ? '音なし・光だけ' : '音あり'}</small></span>
          </div>
        ) : <div />}
        <TunerReading hz={realtime.hz} a4Hz={a4Hz} />
        <div className={styles.progress}>{progress}</div>
        <div aria-label="音割れと余裕" className={clipping || clipSeen ? styles.clip : styles.noClip}>
          {clipping ? '音割れしています' : clipSeen ? '音割れがありました' : `音割れなし${room === '—' ? '' : `・${room}`}`}
        </div>
        <div className={styles.end}>{buttons}</div>
      </div>
    </main>
  );
}

/** 1音を3回 */
export function TakesLive({ state, onStop, onCancel, ...common }: Common & { state: Extract<SessionState, { kind: 'capturing' | 'stopping' }>; onStop: () => void; onCancel: () => void }) {
  const stopping = state.kind === 'stopping';
  const takes = state.kind === 'capturing' ? state.takes : null;
  const done = takes?.counted ?? [];
  const seconds = (t: { start: number; end: number }) => ((t.end - t.start) / state.sampleRate).toFixed(1);
  const tooShort = takes?.lastTooShort && !takes.current ? takes.lastTooShort : null;
  return (
    <Live
      {...common}
      progress={
        <>
          <div className={styles.status}>
            {stopping ? '止めています…' : tooShort ? `${seconds(tooShort)}秒は短すぎます` : `録音中 ${formatClock(state.seconds)} / ${formatClock(MAX_CAPTURE_SECONDS)}`}
          </div>
          <ol className={styles.takes} aria-label="取れた回数">
            {Array.from({ length: takes?.target ?? 3 }, (_, i) => {
              const now = i === done.length && takes?.current;
              return (
                <li key={i} data-state={done[i] ? 'done' : now ? 'now' : undefined}>
                  {done[i] ? `${i + 1}回目 ${seconds(done[i])}秒` : now ? `${now.seconds.toFixed(1)}秒` : `${i + 1}回目`}
                </li>
              );
            })}
          </ol>
        </>
      }
      buttons={
        <>
          <button type="button" onClick={onCancel} disabled={stopping}>中止</button>
          <button type="button" onClick={onStop} disabled={stopping}>停止</button>
        </>
      }
    />
  );
}

/** ロングトーン */
export function LongToneLive({ longTone: l, onFinish, ...common }: Common & { longTone: LongToneState; onFinish: () => void }) {
  return (
    <Live
      {...common}
      clipSeen={l.clipSeen}
      progress={<div className={styles.status}>{l.live.sounding ? `${l.live.count}音目を録音中` : '次の音を待っています'}</div>}
      buttons={<button type="button" onClick={onFinish}>終わる</button>}
    />
  );
}
