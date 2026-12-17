import { AUTO_CORRECTIONS, correctionState, type AutoCorrection, type MicSettings } from '../../domain/model/mic.ts';

const LABEL: Record<AutoCorrection, string> = {
  echoCancellation: 'エコー除去',
  noiseSuppression: 'ノイズ抑制',
  autoGainControl: '自動ゲイン',
};
const STATE_TEXT = { off: 'オフ', on: 'オン', unknown: '不明' } as const;

export type MicStatusView = {
  rows: { key: AutoCorrection; label: string; state: 'off' | 'on' | 'unknown'; text: string }[];
  /** 3種すべてがオフでなければ警告（04 §4.2） */
  warning: string | null;
};

export function micStatusView(mic: MicSettings): MicStatusView {
  const rows = AUTO_CORRECTIONS.map((key) => {
    const state = correctionState(mic.actual, key);
    return { key, label: LABEL[key], state, text: STATE_TEXT[state] };
  });
  const notOff = rows.filter((r) => r.state !== 'off');
  const warning = notOff.length === 0
    ? null
    : `マイクの自動補正がオフになっていません（${notOff.map((r) => `${r.label}：${r.text}`).join('、')}）。結果の比較に影響することがあります`;
  return { rows, warning };
}
