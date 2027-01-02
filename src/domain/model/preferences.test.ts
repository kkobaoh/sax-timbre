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
  it('使い方の案内は、閉じたと保存されるまで未読', () => {
    expect(withDefaults({ referencePitchHz: 440 }).guideSeen).toBe(false);
    expect(withDefaults({ guideSeen: true }).guideSeen).toBe(true);
  });
  it('テーマがない・知らない値なら、端末に合わせる', () => {
    expect(withDefaults({ referencePitchHz: 440 }).theme).toBe('system');
    expect(withDefaults({ theme: 'sepia' as never }).theme).toBe('system');
    expect(withDefaults({ theme: 'dark' }).theme).toBe('dark');
  });
  it('メトロノームの設定がない古い保存にも初期値を補い、範囲外はそろえる', () => {
    expect(withDefaults({ referencePitchHz: 440 }).metronome).toEqual({ bpm: 60, beatsPerBar: 4, volume: 0.6, soundWhileRecording: false });
    expect(withDefaults({ metronome: { bpm: 10, beatsPerBar: 3, volume: 0.2, soundWhileRecording: true } }).metronome).toEqual({ bpm: 30, beatsPerBar: 3, volume: 0.2, soundWhileRecording: true });
  });
});
