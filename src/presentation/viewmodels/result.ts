import { judgeHeadroom, TIGHT_HEADROOM_DB } from '../../domain/audio/headroom.ts';
/** 結果画面の表示用の変換（03 §3.2） */
import type { AnalysisResult, Stat } from '../../domain/model/analysis.ts';
import type { MicSettings } from '../../domain/model/mic.ts';
import { tuningSummary } from '../../domain/metrics/pitchTrack.ts';
import { frameLevels } from '../../domain/segmentation/segmenter.ts';
import { micStatusView } from './micStatus.ts';

export type ResultData = {
  startedAt: Date;
  sampleRate: number;
  samples: Float32Array;
  mic: MicSettings | null;
  clipped: boolean;
  /** 音割れのあったテイク番号（1から） */
  clippedTakes: number[];
  dropouts: number;
  reachedLimit: boolean;
  targetTakes: number;
};

export function fmt(v: number | null | undefined, digits: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const r = v.toFixed(digits);
  return r.startsWith('-') ? `−${r.slice(1)}` : r;
}

export function statText(s: Stat, digits: number, unit = ''): string {
  if (!s) return '—';
  const u = unit ? ` ${unit}` : '';
  return s.sd === null ? `${fmt(s.mean, digits)}${u}` : `${fmt(s.mean, digits)} ± ${fmt(s.sd, digits)}${u}`;
}

/** 警告欄（該当時のみ） */
export function resultWarnings(d: ResultData, a: AnalysisResult | null): string[] {
  const w: string[] = [];
  if (d.clipped) {
    w.push(d.clippedTakes.length
      ? `${d.clippedTakes.map((n) => `${n}回目`).join('・')}に音割れがありました。少し離すか弱く吹いて録り直してください。`
      : '音割れがありました。少し離すか弱く吹いて録り直してください。');
  }
  if (d.dropouts > 0) w.push(`録音が${d.dropouts}回途切れました。録り直してください。`);
  if (d.mic) {
    const m = micStatusView(d.mic).warning;
    if (m) w.push(m);
  }
  if (a) {
    const wrong = a.takes.filter((t) => t.wrongNote).map((t) => `${t.takeIndex + 1}回目`);
    if (wrong.length) w.push(`${wrong.join('・')}は、指定した音と違う高さのようです（吹き間違い）。`);
    const n = a.takes.length;
    if (d.reachedLimit && n < d.targetTakes) {
      w.push(n === 0 ? '上限の60秒に達しましたが、ロングトーンが1回も取れませんでした。録り直してください。' : `上限の60秒に達しました。${n}回分で解析しています。`);
    } else if (n === 0) {
      w.push('ロングトーンを区切れませんでした（3秒以上の音が必要です）。指標は計算していません。');
    }
    // 音割れまではいかないが、上限まで余裕が少ないテイク（音割れは上で出しているので除く）
    const tight = a.takes
      .filter((t) => typeof t.peakDbfs === 'number' && judgeHeadroom(t.peakDbfs) === 'tight' && !d.clippedTakes.includes(t.takeIndex + 1))
      .map((t) => `${t.takeIndex + 1}回目`);
    if (tight.length) w.push(`${tight.join('・')}は上限まで${TIGHT_HEADROOM_DB} dB未満でした（ぎりぎり）。強く吹くと割れるおそれがあります。次は少し離すと安心です。`);
    const excluded = a.takes.filter((t) => t.excluded === 'too-short').length;
    if (excluded) w.push(`${excluded}回分は安定した区間が短すぎるため、平均から除きました。`);
  } else if (d.reachedLimit) {
    w.push('上限の60秒に達したため、自動で止めました。');
  }
  return w;
}

/** 高さのずれと揺れ：テイクがあればテイクの平均、なければ収録全体の有効フレーム */
export function tuningView(a: AnalysisResult) {
  const takes = a.takes.filter((t) => t.pitchOffsetCents !== null);
  if (takes.length) {
    return {
      offset: a.summary.pitchOffsetCents?.mean ?? null,
      sd: a.summary.pitchSdCents?.mean ?? null,
      perTake: takes.map((t) => ({ n: t.takeIndex + 1, offset: t.pitchOffsetCents!, sd: t.pitchSdCents })),
      basis: 'takes' as const,
    };
  }
  const s = tuningSummary(a.series.pitchTrack);
  return { offset: s.offsetCents, sd: s.sdCents, perTake: [], basis: 'whole' as const };
}

/** 音量の時間変化（0.1秒ごと） */
export function levelOverTime(samples: Float32Array, fs: number): { t: number; rmsDb: number }[] {
  return frameLevels(samples, fs, 0.1).map((rmsDb, i) => ({ t: i * 0.1, rmsDb }));
}

/** テイクごとの上限までの余裕。例「1回目 8.2 dB・2回目 5.1 dB（ぎりぎり）」 */
export function takeHeadroomText(a: AnalysisResult): string {
  const parts = a.takes
    .filter((t) => typeof t.peakDbfs === 'number')
    .map((t) => {
      const v = judgeHeadroom(t.peakDbfs);
      const mark = v === 'clipped' ? '（割れ）' : v === 'tight' ? '（ぎりぎり）' : '';
      return `${t.takeIndex + 1}回目 ${Math.max(0, -t.peakDbfs).toFixed(1)} dB${mark}`;
    });
  return parts.length ? parts.join('・') : '—';
}
