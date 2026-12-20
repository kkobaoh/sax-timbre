import { describe, expect, it } from 'vitest';
import { headroomText, recordedView, trialView } from './headroom.ts';

describe('headroom の表示', () => {
  it('試し吹き：音割れの保持中は割れ、それ以外は余裕で判定', () => {
    expect(trialView(-20, true).label).toBe('割れ');
    expect(trialView(-3, false)).toMatchObject({ label: 'ぎりぎり', tone: 'warn' });
    expect(trialView(-12, false)).toMatchObject({ label: '余裕あり', tone: 'ok' });
    expect(trialView(-40, false).label).toBe('小さすぎ');
    expect(trialView(-120, false).tone).toBe('neutral');
  });
  it('上限までの余裕を dB で出す', () => {
    expect(headroomText(-8.24)).toBe('上限まで 8.2 dB');
    expect(headroomText(-120)).toBe('—');
    expect(recordedView(-2).label).toBe('ぎりぎり');
  });
});
