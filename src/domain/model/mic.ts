/** マイクの設定（04-audio-pipeline.md §4.2、07-data.md §7.1） */

export type AutoCorrection = 'echoCancellation' | 'noiseSuppression' | 'autoGainControl';
export const AUTO_CORRECTIONS: readonly AutoCorrection[] = ['echoCancellation', 'noiseSuppression', 'autoGainControl'];

/** getUserMedia で要求する値。3種ともオフ */
export const REQUESTED_MIC = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
} as const;

export type ActualMicSettings = {
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sampleRate?: number;
  channelCount?: number;
  deviceLabel?: string;
};

export type MicSettings = {
  requested: typeof REQUESTED_MIC;
  actual: ActualMicSettings;
  /** 3種すべてが false（オフ）と確認できたか。不明（undefined）はオフとみなさない */
  allOff: boolean;
};

export type CorrectionState = 'off' | 'on' | 'unknown';

export function correctionState(actual: ActualMicSettings, key: AutoCorrection): CorrectionState {
  const v = actual[key];
  return v === false ? 'off' : v === true ? 'on' : 'unknown';
}

export function toMicSettings(actual: ActualMicSettings): MicSettings {
  return {
    requested: REQUESTED_MIC,
    actual,
    allOff: AUTO_CORRECTIONS.every((k) => correctionState(actual, k) === 'off'),
  };
}
