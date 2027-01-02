import { useMemo, useState } from 'react';
import { peakDbfsOf } from '../../domain/audio/headroom.ts';
import type { AnalysisResult } from '../../domain/model/analysis.ts';
import { practiceNoteLabel } from '../../domain/music/noteName.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import { HarmonicListen } from '../components/HarmonicListen.tsx';
import { HarmonicBalanceChart, LevelShapeChart, PeriodChart } from '../components/Charts.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { LevelChart } from '../components/LevelChart.tsx';
import { PitchChart } from '../components/PitchChart.tsx';
import { micStatusView } from '../viewmodels/micStatus.ts';
import { formatSeconds } from '../viewmodels/format.ts';
import { StorageNote } from '../components/StorageNote.tsx';
import { recordedView } from '../viewmodels/headroom.ts';
import { fmt, levelOverTime, resultWarnings, statText, takeHeadroomText, tuningView, type ResultData } from '../viewmodels/result.ts';
import { formatCents } from '../viewmodels/tuner.ts';
import practice from './Practice.module.css';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

type Props = {
  data: ResultData;
  header: { note: WrittenNote; settingName: string; styleName: string; referencePitchHz: number };
  analysis: AnalysisResult | 'pending' | 'failed';
  saved: boolean;
  onPlay: (range?: { start: number; end: number }) => Promise<void>;
  onStopPlayback: () => void;
  /** 加工・合成した音を鳴らす（13-listen.md） */
  onPlaySamples: (samples: Float32Array, sampleRate: number) => Promise<void>;
  onExport: () => Promise<string>;
  onSave?: () => Promise<void>;
  onRetake?: () => void;
  onDelete?: () => Promise<void>;
  onBack?: () => void;
};

const VIEWS = ['高さ', '音色', '音量', '情報'] as const;

/** 指標の表。切り替えごとに、関係する指標だけを出す */
function MetricTable({ takes, rows, note }: { takes: number; rows: [string, string][]; note?: string }) {
  return (
    <section className={panel.panel}>
      <h2 className={panel.title}>指標（{takes}回の平均 ± ばらつき）</h2>
      <table className={panel.metricTable} aria-label="指標の表">
        <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
      </table>
      {note && <p className={panel.note}>{note}</p>}
    </section>
  );
}

/** 結果画面（03 §3.2。RV版：自分の録音のみ） */
export function ResultView({ data: d, header, analysis, saved, onPlay, onStopPlayback, onPlaySamples, onExport, onSave, onRetake, onDelete, onBack }: Props) {
  const [view, setView] = useState<(typeof VIEWS)[number]>('高さ');
  const [playing, setPlaying] = useState(false);
  const [takeSel, setTakeSel] = useState('all');
  const [exported, setExported] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'retake' | 'delete' | 'back' | null>(null);
  const duration = d.samples.length / d.sampleRate;
  const a = typeof analysis === 'object' ? analysis : null;
  const warnings = resultWarnings(d, a);
  const mic = d.mic ? micStatusView(d.mic) : null;
  const tuning = a ? tuningView(a) : null;
  const peakDb = useMemo(() => peakDbfsOf(d.samples, 0, d.samples.length), [d.samples]);
  const peak = recordedView(peakDb, d.clipped);

  const stats = a && a.takes.length > 0 ? a.summary : null;
  const noValues = analysis === 'pending' ? null : <p className={panel.note}>表示できる値がありません。</p>;

  const togglePlay = async () => {
    if (playing) return onStopPlayback();
    setPlaying(true);
    try {
      const t = takeSel === 'all' || !a ? undefined : a.takes[Number(takeSel)]?.take;
      await onPlay(t);
    } finally {
      setPlaying(false);
    }
  };

  const leave = (kind: 'retake' | 'back') => (saved ? (kind === 'retake' ? onRetake?.() : onBack?.()) : setConfirm(kind));

  return (
    <>
      <header className={styles.header}>
        <h1>結果</h1>
        {onBack && <button type="button" className={panel.textButton} onClick={() => leave('back')}>戻る</button>}
      </header>
      <main className={styles.main}>
        <p className={panel.sub}>
          {d.startedAt.toLocaleString('ja-JP')}{'\u3000'}{practiceNoteLabel(header.note)}<br />
          {header.settingName}・{header.styleName}・A={header.referencePitchHz} Hz
          {a && `・${a.takes.length}回`}
        </p>
        {warnings.map((w) => <p key={w} role="alert" className={panel.warn}>{w}</p>)}
        {analysis === 'pending' && <p role="status" className={panel.note}>区切りと指標を計算しています…</p>}
        {analysis === 'failed' && <p role="alert" className={panel.warn}>解析できませんでした。</p>}

        <div className={practice.seg} role="group" aria-label="見る内容">
          {VIEWS.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
        </div>

        {/* 切り替えても、変えた倍音の大きさが残るよう、消さずに隠す */}
        <div className={styles.view} hidden={view !== '高さ'}>
          {tuning ? (
            <section className={panel.panel} aria-labelledby="result-tuning">
              <h2 id="result-tuning" className={panel.title}>高さのずれと揺れ</h2>
              {tuning.offset === null ? (
                <p className={panel.note}>音の高さを確定できる区間がありませんでした。</p>
              ) : (
                <div className={panel.summaryGrid}>
                  <div aria-label="ずれ（平均）">
                    <div className={panel.note}>ずれ（平均）</div>
                    <div className={panel.big}>{formatCents(tuning.offset, 1)}</div>
                    {tuning.perTake.length > 0 && <div className={panel.note}>各回 {tuning.perTake.map((t) => fmt(t.offset, 0)).join(' / ')}</div>}
                  </div>
                  <div aria-label="ピッチの揺れ">
                    <div className={panel.note}>ピッチの揺れ</div>
                    <div className={panel.big}>{tuning.sd === null ? '—' : `${tuning.sd.toFixed(1)} セント`}</div>
                    {tuning.perTake.length > 0 && <div className={panel.note}>各回 {tuning.perTake.map((t) => fmt(t.sd, 1)).join(' / ')}</div>}
                  </div>
                </div>
              )}
              <PitchChart cents={a!.series.pitchTrack} hopSeconds={a!.series.hopSeconds} />
              <p className={panel.note}>{tuning.basis === 'takes' ? '各回の安定した区間（吹き始め0.5秒と終わり0.3秒を除く）で計算しています。' : '区切れなかったため、音が出ている区間だけで計算しています。'}</p>
            </section>
          ) : noValues}
          {stats && <MetricTable takes={a!.takes.length} rows={[['高さのずれ', statText(stats.pitchOffsetCents, 1, 'セント')], ['ピッチの揺れ', statText(stats.pitchSdCents, 1, 'セント')]]} />}
        </div>

        <div className={styles.view} hidden={view !== '音色'}>
          {a && stats ? (
            <>
              <MetricTable takes={a.takes.length} rows={[['明るさ', statText(stats.brightness, 2)], ['息の成分（HNR）', statText(stats.hnrDb, 1, 'dB')]]}
                note="明るさは倍音番号の振幅加重平均（大きいほど明るい）。息の成分は小さいほど息やノイズが多い音です。" />
              <section className={panel.panel} aria-labelledby="result-harm">
                <h2 id="result-harm" className={panel.title}>倍音のバランス</h2>
                <HarmonicBalanceChart stats={a.summary.harmonicsDb} />
              </section>
              {/* 録音を選び直したら（日時が変われば）作り直して、スライダーを初期値に戻す */}
              <HarmonicListen key={d.startedAt.toISOString()} analysis={a} samples={d.samples} sampleRate={d.sampleRate} onPlay={onPlaySamples} onStop={onStopPlayback} />
              <section className={panel.panel} aria-labelledby="result-period">
                <h2 id="result-period" className={panel.title}>1周期の波形</h2>
                <PeriodChart period={a.series.period} />
              </section>
            </>
          ) : noValues}
        </div>

        <div className={styles.view} hidden={view !== '音量'}>
          {a && stats && (
            <>
              <MetricTable takes={a.takes.length} rows={[['音量の揺れ', statText(stats.levelSdDb, 2, 'dB')], ['平均音量', statText(stats.meanLevelDbfs, 1, 'dBFS')]]} />
              <section className={panel.panel} aria-labelledby="result-shape">
                <h2 id="result-shape" className={panel.title}>音量の形</h2>
                <LevelShapeChart shape={a.series.levelShape} hopSeconds={a.series.hopSeconds} />
              </section>
            </>
          )}
          <section className={panel.panel} aria-labelledby="result-level">
            <h2 id="result-level" className={panel.title}>音量の時間変化</h2>
            <LevelChart track={levelOverTime(d.samples, d.sampleRate)} duration={duration} />
          </section>
        </div>

        <div className={styles.view} hidden={view !== '情報'}>
          <section className={panel.panel} aria-labelledby="result-info">
            <h2 id="result-info" className={panel.title}>録音の情報</h2>
            <table className={panel.info}>
              <tbody>
                <tr><th scope="row">長さ</th><td>{formatSeconds(duration)}</td></tr>
                <tr><th scope="row">サンプルレート</th><td>{d.sampleRate} Hz</td></tr>
                <tr><th scope="row">音割れ</th><td>{d.clipped ? 'あり' : 'なし'}</td></tr>
                <tr><th scope="row">いちばん大きい音</th><td>{peak.detail === '—' ? '—' : `${fmt(peakDb, 1)} dBFS（${peak.detail}、${peak.label}）`}</td></tr>
                {a && <tr><th scope="row">上限までの余裕</th><td>{takeHeadroomText(a)}</td></tr>}
                <tr><th scope="row">途切れ</th><td>{d.dropouts > 0 ? `あり（${d.dropouts}回）` : 'なし'}</td></tr>
                {mic?.rows.map((m) => <tr key={m.key}><th scope="row">{m.label}</th><td>{m.text}</td></tr>)}
                {d.mic?.actual.deviceLabel && <tr><th scope="row">マイク</th><td>{d.mic.actual.deviceLabel}</td></tr>}
                {a && <tr><th scope="row">背景音</th><td>{fmt(a.segmentation.backgroundDb, 0)} dBFS（区切りのしきい値 {fmt(a.segmentation.thresholdDb, 0)} dBFS）</td></tr>}
              </tbody>
            </table>
          </section>
          <StorageNote />
        </div>

        <div className={styles.playRow}>
          <label htmlFor="play-take">再生する範囲</label>
          <select id="play-take" value={takeSel} onChange={(e) => setTakeSel(e.target.value)}>
            <option value="all">全体</option>
            {a?.takes.map((t, i) => <option key={i} value={i}>{i + 1}回目</option>)}
          </select>
          <button type="button" className={panel.secondary} onClick={() => void togglePlay()}>{playing ? '再生を止める' : '再生'}</button>
        </div>
        <div className={styles.resultActions}>
          <button type="button" className={panel.secondary} onClick={() => void onExport().then(setExported)}>WAVを書き出す</button>
          {onRetake && <button type="button" className={panel.secondary} onClick={() => leave('retake')}>録り直す</button>}
          {onDelete && <button type="button" className={panel.secondary} onClick={() => setConfirm('delete')}>この録音を削除</button>}
          {onSave && !saved && <button type="button" className={panel.primary} disabled={analysis === 'pending'} onClick={() => void onSave()}>保存</button>}
        </div>
        {exported && <p role="status" className={panel.note}>{exported} を保存しました（端末の「ダウンロード」）。</p>}
        {saved && onSave && <p role="status" className={panel.ok}>保存しました。分析の一覧から開けます。</p>}
      </main>

      {(confirm === 'retake' || confirm === 'back') && (
        <ConfirmDialog
          title="保存していません"
          message="この録音はまだ保存していません。保存せずに離れると、録音と結果は消えます。"
          confirmLabel={confirm === 'retake' ? '保存せずに録り直す' : '保存せずに戻る'}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            if (confirm === 'retake') onRetake?.();
            else onBack?.();
          }}
        />
      )}
      {confirm === 'delete' && (
        <ConfirmDialog
          title="録音を削除しますか？"
          message="音声と結果を削除します。元に戻せません。"
          confirmLabel="削除する"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void onDelete?.();
          }}
        />
      )}
    </>
  );
}
