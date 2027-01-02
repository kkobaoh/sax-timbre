import { useMemo, useRef, useState } from 'react';
import type { Assignment, LabRun, LabTake } from '../../application/usecases/runLabAnalysis.ts';
import type { AnalysisParams, SegmentationParams } from '../../domain/model/params.ts';
import type { Preferences } from '../../domain/model/preferences.ts';
import type { PlayingStyle, Recording } from '../../domain/model/recording.ts';
import { practiceNoteLabel } from '../../domain/music/noteName.ts';
import type { Condition, DayJudgement } from '../../domain/validation/adoption.ts';
import { LAB_METRICS } from '../../domain/validation/labMetrics.ts';
import {
  ANALYSIS_RANGES, changedKeys, DEFAULT_LAB_PARAMS, labParamsToJson, parseLabParams, SEGMENTATION_RANGES, validateLabParams, type LabParams,
} from '../../domain/validation/paramsRange.ts';
import { PitchChart } from '../components/PitchChart.tsx';
import { LevelChart } from '../components/LevelChart.tsx';
import { TIGHT_HEADROOM_DB } from '../../domain/audio/headroom.ts';
import { isTight, recordedView } from '../viewmodels/headroom.ts';
import { axisRange, differsFromOfficial, VERDICT_TEXT, verdictReasons } from '../viewmodels/lab.ts';
import { fmt, levelOverTime } from '../viewmodels/result.ts';
import styles from './Screen.module.css';
import panel from '../components/Panel.module.css';

export type LabUseCases = {
  recordings(a: Assignment): Promise<Recording[]>;
  dayOf(iso: string): string;
  run(a: Assignment, params: LabParams, opts: { signal: AbortSignal; onProgress: (done: number, total: number) => void }): Promise<LabRun>;
  loadSamples(recordingId: string): Promise<{ samples: Float32Array; sampleRate: number } | null>;
};

type Props = {
  useCases: LabUseCases;
  prefs: Preferences;
  styles: PlayingStyle[];
  updatePrefs: (patch: Partial<Preferences>) => Promise<void>;
  player: { play(samples: Float32Array, sampleRate: number, range?: { start: number; end: number }): Promise<void>; stop(): void };
  onBack: () => void;
};

const CONDITIONS: { key: Condition; label: string }[] = [
  { key: 'a', label: 'A' },
  { key: 'b', label: 'B' },
  { key: 'control', label: '対照（A 休憩後）' },
];

const sameParams = (x: LabParams, y: LabParams) => labParamsToJson(x) === labParamsToJson(y);

/** 検証ラボ（12 §12.5） */
export function LabScreen({ useCases, prefs, styles: styleList, updatePrefs, player, onBack }: Props) {
  const note = prefs.lastNote;
  const assignment: Assignment = prefs.labAssignment && prefs.labAssignment.note === note ? prefs.labAssignment : { note, a: null, b: null, control: null };
  const params = prefs.labParams ?? DEFAULT_LAB_PARAMS;
  const [recs, setRecs] = useState<Recording[] | null>(null);
  const [official, setOfficial] = useState<{ key: string; run: LabRun } | null>(null);
  const [trial, setTrial] = useState<{ params: LabParams; run: LabRun } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState('brightness');
  const [selected, setSelected] = useState<LabTake | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const assignmentKey = JSON.stringify(assignment);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  if (loadedKey !== assignmentKey) {
    setLoadedKey(assignmentKey);
    setRecs(null);
    setTrial(null);
    setSelected(null);
    void useCases.recordings(assignment).then(setRecs);
  }

  const setAssignment = (patch: Partial<Assignment>) => void updatePrefs({ labAssignment: { ...assignment, ...patch } });
  const setParams = (p: LabParams) => void updatePrefs({ labParams: sameParams(p, DEFAULT_LAB_PARAMS) ? null : p });
  const errors = validateLabParams(params);
  const changed = new Set(changedKeys(params));

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    const days = new Set<string>();
    for (const r of recs ?? []) {
      const c = r.playingStyleId === assignment.a ? 'a' : r.playingStyleId === assignment.b ? 'b' : 'control';
      const d = useCases.dayOf(r.createdAt);
      days.add(d);
      m.set(`${c}|${d}`, (m.get(`${c}|${d}`) ?? 0) + r.takes.length);
    }
    return { m, days: [...days].sort() };
  }, [recs, assignment.a, assignment.b, useCases]);

  const recompute = async () => {
    setError(null);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      let off = official?.key === assignmentKey ? official.run : null;
      const total = (recs?.length ?? 0) * (off || sameParams(params, DEFAULT_LAB_PARAMS) ? 1 : 2);
      let base = 0;
      const onProgress = (done: number) => setProgress({ done: base + done, total });
      setProgress({ done: 0, total });
      if (!off) {
        off = await useCases.run(assignment, DEFAULT_LAB_PARAMS, { signal: ctrl.signal, onProgress });
        setOfficial({ key: assignmentKey, run: off });
        base = recs?.length ?? 0;
      }
      const run = sameParams(params, DEFAULT_LAB_PARAMS) ? off : await useCases.run(assignment, params, { signal: ctrl.signal, onProgress });
      setTrial({ params, run });
    } catch (e) {
      setError(e instanceof Error && e.name === 'AbortError' ? '中断しました。' : `計算できませんでした：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProgress(null);
    }
  };

  const copyJson = async () => {
    const json = labParamsToJson(params);
    setCopied(json);
    await navigator.clipboard?.writeText(json).catch(() => {});
  };

  const run = trial?.run ?? null;
  const officialRun = official?.key === assignmentKey ? official.run : null;
  const stale = trial && !sameParams(trial.params, params);
  const selectedMetric = LAB_METRICS.find((m) => m.key === metric)!;
  const styleOptions = (value: string | null, onChange: (v: string | null) => void, id: string) => (
    <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">選ばない</option>
      {styleList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );

  return (
    <>
      <header className={styles.header}>
        <h1>検証ラボ</h1>
        <button type="button" className={panel.textButton} onClick={onBack}>分析に戻る</button>
      </header>
      <main className={styles.main}>
        <section className={panel.panel} aria-labelledby="lab-target">
          <h2 id="lab-target" className={panel.title}>対象</h2>
          <p className={panel.sub}>{practiceNoteLabel(note)}</p>
          <div className={panel.formGrid}>
            <div className={panel.field}><label htmlFor="lab-a">条件A</label>{styleOptions(assignment.a, (v) => setAssignment({ a: v }), 'lab-a')}</div>
            <div className={panel.field}><label htmlFor="lab-b">条件B</label>{styleOptions(assignment.b, (v) => setAssignment({ b: v }), 'lab-b')}</div>
            <div className={panel.field}><label htmlFor="lab-c">対照（A 休憩後）</label>{styleOptions(assignment.control, (v) => setAssignment({ control: v }), 'lab-c')}</div>
          </div>
          {recs && (
            <table className={panel.metricTable} aria-label="テイク数">
              <thead><tr><th>条件</th>{counts.days.map((d) => <th key={d}>{d}</th>)}</tr></thead>
              <tbody>
                {CONDITIONS.map((c) => (
                  <tr key={c.key}><th scope="row">{c.label}</th>{counts.days.map((d) => <td key={d}>{counts.m.get(`${c.key}|${d}`) ?? 0}</td>)}</tr>
                ))}
              </tbody>
            </table>
          )}
          {recs && recs.length === 0 && <p className={panel.note}>割り当てた吹き方の録音がありません。練習画面の「設定」で吹き方を選んで録音・保存してください。</p>}
        </section>

        <details className={panel.panel}>
          <summary className={panel.title}>パラメータ{changed.size > 0 && `（正式な値と違う項目 ${changed.size}）`}</summary>
          <h3 className={panel.title}>解析</h3>
          {(Object.keys(ANALYSIS_RANGES) as (keyof AnalysisParams)[]).map((k) => {
            const r = ANALYSIS_RANGES[k];
            const id = `p-analysis-${k}`;
            const isChanged = changed.has(`analysis.${k}`);
            return (
              <div key={k} className={panel.field}>
                <label htmlFor={id}>{r.label}{r.unit && `（${r.unit}）`}{isChanged && <span className={panel.badge} style={{ marginLeft: 6 }}>正式：{String(DEFAULT_LAB_PARAMS.analysis[k])}</span>}</label>
                {r.options ? (
                  <select id={id} value={params.analysis[k]} onChange={(e) => setParams({ ...params, analysis: { ...params.analysis, [k]: Number(e.target.value) } })}>
                    {r.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input id={id} type="number" inputMode="decimal" min={r.min} max={r.max} step={r.step} value={params.analysis[k]}
                    onChange={(e) => setParams({ ...params, analysis: { ...params.analysis, [k]: e.target.value === '' ? Number.NaN : Number(e.target.value) } })} />
                )}
              </div>
            );
          })}
          <h3 className={panel.title}>区切り</h3>
          <div className={panel.field}>
            <label htmlFor="p-seg-background">背景音の求め方{changed.has('segmentation.background') && <span className={panel.badge}>正式：直前1秒</span>}</label>
            <select id="p-seg-background" value={params.segmentation.background} onChange={(e) => setParams({ ...params, segmentation: { ...params.segmentation, background: e.target.value as SegmentationParams['background'] } })}>
              <option value="pre-roll">録音開始直前1秒の中央値</option>
              <option value="percentile">収録全体のパーセンタイル</option>
            </select>
          </div>
          {(Object.keys(SEGMENTATION_RANGES) as (keyof typeof SEGMENTATION_RANGES)[]).map((k) => {
            const r = SEGMENTATION_RANGES[k];
            const id = `p-seg-${k}`;
            return (
              <div key={k} className={panel.field}>
                <label htmlFor={id}>{r.label}{r.unit && `（${r.unit}）`}{changed.has(`segmentation.${k}`) && <span className={panel.badge}>正式：{String(DEFAULT_LAB_PARAMS.segmentation[k])}</span>}</label>
                <input id={id} type="number" inputMode="decimal" min={r.min} max={r.max} step={r.step} value={params.segmentation[k]}
                  onChange={(e) => setParams({ ...params, segmentation: { ...params.segmentation, [k]: e.target.value === '' ? Number.NaN : Number(e.target.value) } })} />
              </div>
            );
          })}
          {errors.map((e) => <p key={e} role="alert" className={panel.warn}>{e}</p>)}
          <div className={panel.actions}>
            <button type="button" className={panel.secondary} onClick={() => setParams(DEFAULT_LAB_PARAMS)}>正式な値に戻す</button>
            <button type="button" className={panel.secondary} onClick={() => void copyJson()}>JSONをコピー</button>
          </div>
          <button type="button" className={panel.secondary} onClick={() => { setPasteOpen(true); setPasteErrors([]); }}>JSONを貼り付け</button>
          {copied && (
            <div className={panel.field}>
              <label htmlFor="copied-json">コピーしたJSON（コードの正式な値 params.ts に貼る）</label>
              <textarea id="copied-json" readOnly rows={6} value={copied} />
            </div>
          )}
          {pasteOpen && (
            <div className={panel.field}>
              <label htmlFor="paste-json">貼り付けるJSON</label>
              <textarea id="paste-json" rows={6} value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
              {pasteErrors.map((e) => <p key={e} role="alert" className={panel.warn}>{e}</p>)}
              <div className={panel.actions}>
                <button type="button" className={panel.secondary} onClick={() => setPasteOpen(false)}>やめる</button>
                <button type="button" className={panel.primary} onClick={() => {
                  const r = parseLabParams(pasteText);
                  if (!r.ok) return setPasteErrors(r.errors);
                  setParams(r.params);
                  setPasteOpen(false);
                  setPasteText('');
                }}>この値にする</button>
              </div>
            </div>
          )}
        </details>

        <div className={panel.labBar}>
          {progress ? (
            <div className={panel.panel} role="status">
              <p>再計算しています… {progress.done} / {progress.total}</p>
              <button type="button" className={panel.secondary} onClick={() => abortRef.current?.abort()}>中断</button>
            </div>
          ) : (
            <button type="button" className={panel.primary} disabled={errors.length > 0 || !recs || recs.length === 0} onClick={() => void recompute()}>再計算</button>
          )}
        </div>
        {error && <p role="alert" className={panel.warn}>{error}</p>}
        {stale && <p className={panel.note}>パラメータを変えました。「再計算」で結果に反映します。</p>}

        {run && (
          <section className={panel.panel} aria-labelledby="lab-table">
            <h2 id="lab-table" className={panel.title}>判定表</h2>
            <p className={panel.note}>採用：2日とも |Δ| &gt; 2s で同じ向き、かつ対照の差 |Δc| が |Δ| の半分未満。印「★」は正式な値での判定と違う指標。</p>
            <HeadroomSummary takes={run.takes} />
            <div style={{ overflowX: 'auto' }}>
              <table className={panel.metricTable} aria-label="判定表">
                <thead>
                  <tr><th>指標</th><th>判定</th>{run.judgements[0]?.days.map((d) => <th key={d.day}>{d.day}<br />A／B／対照・Δ・2s・Δc</th>)}</tr>
                </thead>
                <tbody>
                  {run.judgements.map((j) => {
                    const m = LAB_METRICS.find((x) => x.key === j.metric)!;
                    const diff = differsFromOfficial(j, officialRun?.judgements.find((o) => o.metric === j.metric));
                    return (
                      <tr key={j.metric} data-metric={j.metric}>
                        <th scope="row">{m.label}{diff && <span aria-label="正式な値での判定と違う"> ★</span>}</th>
                        <td>
                          <strong data-verdict={j.verdict}>{VERDICT_TEXT[j.verdict]}</strong>
                          {j.reasons.length > 0 && <div className={panel.note} data-reasons>{verdictReasons(j)}</div>}
                        </td>
                        {j.days.map((d) => <DayCell key={d.day} d={d} digits={m.digits} />)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {run && (
          <section className={panel.panel} aria-labelledby="lab-dots">
            <h2 id="lab-dots" className={panel.title}>テイクの値</h2>
            <div className={panel.field}>
              <label htmlFor="lab-metric">指標</label>
              <select id="lab-metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
                {LAB_METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </div>
            <DotPlot takes={run.takes} metric={metric} unit={selectedMetric.unit} onSelect={setSelected} selected={selected} />
          </section>
        )}

        {selected && run && (
          <TakeInspector take={selected} run={run} useCases={useCases} player={player} metricLabel={selectedMetric.label} digits={selectedMetric.digits} metric={metric} />
        )}
      </main>
    </>
  );
}

function DayCell({ d, digits }: { d: DayJudgement; digits: number }) {
  const s = (c: DayJudgement['a']) => (c.mean === null ? '—' : c.sd === null ? `${fmt(c.mean, digits)}` : `${fmt(c.mean, digits)}±${fmt(c.sd, digits)}`);
  return (
    <td>
      <div>{s(d.a)}／{s(d.b)}／{s(d.control)}</div>
      <div className={panel.note}>Δ {fmt(d.delta, digits)}・2s {fmt(d.twoS, digits)}・Δc {fmt(d.deltaControl, digits)}{d.large ? '・差大' : ''}{d.controlSimilar ? '・対照も同程度' : ''}</div>
    </td>
  );
}

/** 上限まで余裕の少ないテイクの数（割れ・ぎりぎりは倍音の値が歪むことがある） */
function HeadroomSummary({ takes }: { takes: LabTake[] }) {
  const verdicts = takes.map((t) => recordedView(t.metrics.peakDbfs).verdict);
  const clipped = verdicts.filter((v) => v === 'clipped').length;
  const tight = verdicts.filter((v) => v === 'tight').length;
  if (clipped + tight === 0) return <p className={panel.note} data-headroom="ok">すべてのテイクで上限まで{TIGHT_HEADROOM_DB} dB以上の余裕がありました。</p>;
  return (
    <p className={panel.warn} data-headroom="tight">
      上限まで余裕の少ないテイクが{clipped + tight}件あります（割れ {clipped}件、ぎりぎり {tight}件）。歪んで倍音の値が変わっていることがあるので、テイクの値の図（オレンジの枠）で確かめてください。
    </p>
  );
}

function DotPlot({ takes, metric, unit, onSelect, selected }: { takes: LabTake[]; metric: string; unit: string; onSelect: (t: LabTake) => void; selected: LabTake | null }) {
  const W = 360, H = 200, top = 10, bottom = 24;
  const pts = takes.filter((t) => typeof t.values[metric] === 'number');
  const days = [...new Set(takes.map((t) => t.day))].sort();
  const { min, max } = axisRange(pts.map((t) => t.values[metric] as number));
  const y = (v: number) => top + (1 - (v - min) / (max - min)) * (H - top - bottom);
  const groupW = W / CONDITIONS.length;
  return (
    <figure className={panel.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="テイクの値の図">
        {CONDITIONS.map((c, ci) => {
          const cx = ci * groupW + groupW / 2;
          const vals = pts.filter((t) => t.condition === c.key).map((t) => t.values[metric] as number);
          const m = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
          const sdv = vals.length > 1 && m !== null ? Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / (vals.length - 1)) : null;
          return (
            <g key={c.key}>
              <text x={cx} y={H - 6} textAnchor="middle" className={panel.axisText}>{c.label}</text>
              {m !== null && <line x1={cx - 30} x2={cx + 30} y1={y(m)} y2={y(m)} className={panel.errBar} />}
              {m !== null && sdv !== null && <line x1={cx + 34} x2={cx + 34} y1={y(m + sdv)} y2={y(m - sdv)} className={panel.errBar} />}
            </g>
          );
        })}
        {pts.map((t, i) => {
          const ci = CONDITIONS.findIndex((c) => c.key === t.condition);
          const di = days.indexOf(t.day);
          // 条件の中を日ごとに分け、さらにテイクごとに横へずらして重ならないようにする
          const group = pts.filter((p) => p.condition === t.condition && p.day === t.day);
          const k = group.indexOf(t);
          const subW = (groupW - 16) / Math.max(1, days.length);
          const step = Math.min(10, (subW - 8) / Math.max(1, group.length - 1));
          const cx = ci * groupW + 8 + subW * di + subW / 2 + (k - (group.length - 1) / 2) * step;
          const cy = y(t.values[metric] as number);
          const isSel = selected?.recordingId === t.recordingId && selected.takeIndex === t.takeIndex;
          const room = recordedView(t.metrics.peakDbfs);
          const tight = isTight(room.verdict);
          const label = `${t.condition === 'control' ? '対照' : t.condition.toUpperCase()}・${t.day}・${t.takeIndex + 1}回目：${(t.values[metric] as number).toFixed(2)}${unit}${tight ? `（${room.detail}、${room.label}）` : ''}`;
          const cls = `${isSel ? panel.dotSelected : panel.dot}${tight ? ` ${panel.dotTight}` : ''}`;
          const common = { role: 'button', 'aria-label': label, tabIndex: 0, onClick: () => onSelect(t), onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && onSelect(t), className: cls, 'data-tight': tight || undefined };
          return di % 2 === 0 ? <circle key={i} cx={cx} cy={cy} r={5} {...common} /> : <rect key={i} x={cx - 4.5} y={cy - 4.5} width={9} height={9} {...common} />;
        })}
      </svg>
      <figcaption className={panel.note}>○＝{days[0] ?? ''}、□＝{days[1] ?? ''}。横線は平均、縦線は±標準偏差。オレンジの枠は上限まで余裕の少ない（ぎりぎり・割れ）テイク。点を押すとそのテイクを確認できます</figcaption>
    </figure>
  );
}

function TakeInspector({ take, run, useCases, player, metricLabel, digits, metric }: {
  take: LabTake; run: LabRun; useCases: LabUseCases; player: Props['player']; metricLabel: string; digits: number; metric: string;
}) {
  const [audio, setAudio] = useState<{ id: string; samples: Float32Array; sampleRate: number } | null>(null);
  if (!audio || audio.id !== take.recordingId) {
    void useCases.loadSamples(take.recordingId).then((a) => a && setAudio({ id: take.recordingId, ...a }));
  }
  const analysis = run.analyses.get(take.recordingId);
  const t = take.metrics;
  return (
    <section className={panel.panel} aria-labelledby="lab-take">
      <h2 id="lab-take" className={panel.title}>テイクの確認：{take.day}・{take.condition === 'control' ? '対照' : take.condition.toUpperCase()}・{take.takeIndex + 1}回目</h2>
      <p>{metricLabel}：{fmt(take.values[metric], digits)}{t.excluded && `（${t.excluded === 'too-short' ? '安定区間が短すぎます' : '高さを確定できません'}）`}</p>
      <p>いちばん大きい音：{fmt(t.peakDbfs, 1)} dBFS（{recordedView(t.peakDbfs).detail}、{recordedView(t.peakDbfs).label}）</p>
      {audio && (
        <>
          <LevelChart track={levelOverTime(audio.samples, audio.sampleRate)} duration={audio.samples.length / audio.sampleRate} />
          <p className={panel.note}>
            このテイク：{(t.take.start / audio.sampleRate).toFixed(2)}〜{(t.take.end / audio.sampleRate).toFixed(2)}秒、
            安定区間：{(t.steady.start / audio.sampleRate).toFixed(2)}〜{(t.steady.end / audio.sampleRate).toFixed(2)}秒
            {analysis && `、背景音 ${fmt(analysis.segmentation.backgroundDb, 0)} dBFS`}
          </p>
          {analysis && <PitchChart cents={analysis.series.pitchTrack} hopSeconds={analysis.series.hopSeconds} label="この録音の高さの軌跡" />}
          <button type="button" className={panel.secondary} onClick={() => void player.play(audio.samples, audio.sampleRate, t.take)}>このテイクを再生</button>
        </>
      )}
    </section>
  );
}
