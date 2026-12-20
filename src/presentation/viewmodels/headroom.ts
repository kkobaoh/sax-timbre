import { judgeHeadroom, TIGHT_HEADROOM_DB, type HeadroomVerdict } from '../../domain/audio/headroom.ts';
import { MIN_DBFS } from '../../domain/audio/level.ts';

export type HeadroomView = { verdict: HeadroomVerdict; label: string; detail: string; tone: 'ok' | 'warn' | 'neutral' };

const LABEL: Record<HeadroomVerdict, string> = {
  clipped: '割れ',
  tight: 'ぎりぎり',
  ok: '余裕あり',
  quiet: '小さすぎ',
  silent: '—',
};

/** 上限までの余裕（dB）の表示。例「上限まで 8.2 dB」 */
export function headroomText(peakDb: number): string {
  if (peakDb <= MIN_DBFS) return '—';
  const room = Math.max(0, -peakDb);
  return `上限まで ${room.toFixed(1)} dB`;
}

/** 試し吹きの判定（録音画面の音量メーター） */
export function trialView(recentPeakDb: number, clipping: boolean): HeadroomView {
  const verdict = clipping ? 'clipped' : judgeHeadroom(recentPeakDb);
  const detail = {
    clipped: '音割れしています。スマホを離すか、ベルの正面からずらしてください',
    tight: `上限まで ${TIGHT_HEADROOM_DB} dB 未満です。ff やアクセントで割れることがあります。少し離すと安心です`,
    ok: 'このくらいの距離で録れます',
    quiet: '音が小さすぎます。少し近づけてください',
    silent: 'いちばん大きく吹く音を試し吹きすると判定します',
  }[verdict];
  const tone = verdict === 'ok' ? 'ok' : verdict === 'silent' ? 'neutral' : 'warn';
  return { verdict, label: LABEL[verdict], detail, tone };
}

/** 録音・テイクの記録（結果画面、検証ラボ） */
export function recordedView(peakDb: number, clipped = false): HeadroomView {
  const verdict = clipped ? 'clipped' : judgeHeadroom(peakDb);
  const tone = verdict === 'ok' ? 'ok' : verdict === 'silent' ? 'neutral' : 'warn';
  return { verdict, label: LABEL[verdict], detail: headroomText(peakDb), tone };
}

/** 余裕が足りない（割れ・ぎりぎり）か */
export const isTight = (v: HeadroomVerdict) => v === 'clipped' || v === 'tight';
