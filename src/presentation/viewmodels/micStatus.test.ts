import { describe, expect, it } from 'vitest';
import { toMicSettings } from '../../domain/model/mic.ts';
import { micStatusView } from './micStatus.ts';

describe('micStatusView', () => {
  it('すべてオフなら警告なし', () => {
    const v = micStatusView(toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }));
    expect(v.rows.map((r) => `${r.label}${r.text}`)).toEqual(['エコー除去オフ', 'ノイズ抑制オフ', '自動ゲインオフ']);
    expect(v.warning).toBeNull();
  });

  it('オンのものを警告に挙げる（04 §4.2 の文言）', () => {
    const v = micStatusView(toMicSettings({ echoCancellation: false, noiseSuppression: false, autoGainControl: true }));
    expect(v.rows[2]).toMatchObject({ state: 'on', text: 'オン' });
    expect(v.warning).toBe('マイクの自動補正がオフになっていません（自動ゲイン：オン）。結果の比較に影響することがあります');
  });

  it('不明も警告に挙げる', () => {
    const v = micStatusView(toMicSettings({ echoCancellation: true, autoGainControl: false }));
    expect(v.warning).toContain('エコー除去：オン、ノイズ抑制：不明');
  });
});
