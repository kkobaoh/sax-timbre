import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, isValidReferencePitch, withDefaults } from './preferences.ts';

describe('設定', () => {
  it('基準ピッチは438〜445の整数', () => {
    expect(isValidReferencePitch(438)).toBe(true);
    expect(isValidReferencePitch(445)).toBe(true);
    expect(isValidReferencePitch(437)).toBe(false);
    expect(isValidReferencePitch(442.5)).toBe(false);
  });
  it('保存がなければ初期値、範囲外の値は初期値に戻す', () => {
    expect(withDefaults(undefined)).toEqual(DEFAULT_PREFERENCES);
    expect(withDefaults({ referencePitchHz: 500, showRealtimeHarmonics: false })).toMatchObject({ referencePitchHz: 442, showRealtimeHarmonics: false });
  });
});
