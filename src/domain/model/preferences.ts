import { DEFAULT_METRONOME, normalizeMetronome, type MetronomeSettings } from '../metronome/metronome.ts';
import type { WrittenNote } from '../music/note.ts';
import type { AnalysisParams, SegmentationParams } from './params.ts';

/** 画面の色。system は端末の設定に合わせる */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** 設定（07 §7.1） */
export type Preferences = {
  lastNote: WrittenNote;
  lastSettingId: string | null;
  lastPlayingStyleId: string | null;
  /** 基準ピッチ（A4、Hz）。438〜445 */
  referencePitchHz: number;
  showRealtimeHarmonics: boolean;
  enabledNotes: WrittenNote[];
  targetFactor: number;
  /** 検証ラボで試している値 */
  labParams: { analysis: AnalysisParams; segmentation: SegmentationParams } | null;
  /** 検証ラボでの吹き方の割り当て */
  labAssignment: { note: WrittenNote; a: string | null; b: string | null; control: string | null } | null;
  /** メトロノーム（14-metronome.md） */
  metronome: MetronomeSettings;
  /** 初回の使い方の案内を閉じたか（03 §3.6） */
  guideSeen: boolean;
  theme: Theme;
};

export const REFERENCE_PITCH_RANGE = { min: 438, max: 445 } as const;

export const DEFAULT_PREFERENCES: Preferences = {
  lastNote: 'G4',
  lastSettingId: null,
  lastPlayingStyleId: null,
  referencePitchHz: 442,
  showRealtimeHarmonics: true,
  enabledNotes: ['G4'],
  targetFactor: 0.9,
  labParams: null,
  labAssignment: null,
  metronome: DEFAULT_METRONOME,
  guideSeen: false,
  theme: 'system',
};

export function isValidReferencePitch(hz: number): boolean {
  return Number.isInteger(hz) && hz >= REFERENCE_PITCH_RANGE.min && hz <= REFERENCE_PITCH_RANGE.max;
}

/** 保存されていた値に、後から増えた項目の初期値を補う */
export function withDefaults(stored: Partial<Preferences> | undefined): Preferences {
  const p = { ...DEFAULT_PREFERENCES, ...(stored ?? {}) };
  if (!isValidReferencePitch(p.referencePitchHz)) p.referencePitchHz = DEFAULT_PREFERENCES.referencePitchHz;
  if (!THEMES.includes(p.theme)) p.theme = DEFAULT_PREFERENCES.theme;
  p.metronome = normalizeMetronome(p.metronome);
  return p;
}
