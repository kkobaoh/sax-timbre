import { describe, expect, it } from 'vitest';
import { correctionState, toMicSettings } from './mic.ts';

describe('マイクの自動補正', () => {
  it('3種すべて false ならオフと確認できた', () => {
    const m = toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: 48000 });
    expect(m.allOff).toBe(true);
    expect(m.requested).toEqual({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    expect(m.actual.sampleRate).toBe(48000);
  });

  it('1つでもオンならオフではない', () => {
    expect(toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: true }).allOff).toBe(false);
  });

  it('値が取れない（undefined）ものは不明で、オフとはみなさない', () => {
    const actual = { echoCancellation: false, noiseSuppression: false };
    expect(correctionState(actual, 'autoGainControl')).toBe('unknown');
    expect(correctionState(actual, 'echoCancellation')).toBe('off');
    expect(correctionState({ autoGainControl: true }, 'autoGainControl')).toBe('on');
    expect(toMicSettings(actual).allOff).toBe(false);
  });
});
