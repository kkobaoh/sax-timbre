import { describe, expect, it } from 'vitest';
import { change, megabytes, noteName, recordSummary, practiceView, startOptions } from './longtone.ts';

const hz = (m: number) => 442 * 2 ** ((m - 69) / 12);

describe('ロングトーン用の画面の表示', () => {
  it('音名・ずれ・判定・針', () => {
    expect(practiceView(hz(58.05), 442)).toEqual({ solfege: 'ソ', written: 'G4', cents: '+5', judgement: '合っています', needle: 0.55 });
    expect(practiceView(hz(56.85), 442)).toMatchObject({ solfege: 'ファ♯', cents: '−15', judgement: '少し低い' });
    expect(practiceView(hz(57.3), 442)).toMatchObject({ cents: '+30', judgement: '高い' });
    expect(practiceView(null, 442)).toBeNull();
  });
  it('前回 → 今回。なければ「—」', () => {
    expect(change(4.6, -3.2)).toBe('+5 → −3');
    expect(change(null, 0.2)).toBe('— → ±0');
    expect(change(5.04, null, 1)).toBe('5.0 → —');
  });
  it('始めの音は高い順。真ん中のソは名前を付ける', () => {
    const o = startOptions();
    expect(o[0]).toEqual({ midi: 81, label: 'ファ♯（F♯6）' });
    expect(o.at(-1)).toEqual({ midi: 49, label: 'シ♭（B♭3）' });
    expect(o.find((x) => x.midi === 58)!.label).toBe('真ん中のソ（G4）');
  });
  it('これまでの記録の1行', () => {
    const notes = [{}, {}] as never[];
    const s = { startedAt: new Date(2027, 0, 2, 9, 5).toISOString(), startMidi: 58, breaths: [{ durationSamples: 1_000_000, notes }, { durationSamples: 500_000, notes: notes.slice(1) }] };
    expect(recordSummary(s)).toEqual({ date: '2027/1/2 09:05', detail: 'ソ（G4）から・3音', bytes: 3_000_000 });
    expect(megabytes(3_000_000)).toBe('3.0 MB');
    expect(megabytes(20_000)).toBe('0.1 MB');
  });
  it('音が分からないとき', () => {
    expect(noteName(null)).toEqual({ solfege: '不明', written: '' });
  });
});
