import { describe, expect, it } from 'vitest';
import { change, megabytes, noteName, recordSummary, startOptions } from './longtone.ts';

describe('ロングトーン用の画面の表示', () => {
  it('前回 → 今回。なければ「—」', () => {
    expect(change(4.6, -3.2)).toBe('+5 → −3');
    expect(change(null, 0.2)).toBe('— → ±0');
    expect(change(5.04, null, 1)).toBe('5.0 → —');
  });
  it('始めの音は高い順。真ん中のソは名前を付ける', () => {
    const o = startOptions();
    expect(o[0]).toEqual({ midi: 81, label: 'F♯6（ファ♯）' });
    expect(o.at(-1)).toEqual({ midi: 49, label: 'B♭3（シ♭）' });
    expect(o.find((x) => x.midi === 58)!.label).toBe('G4（真ん中のソ）');
  });
  it('これまでの記録の1行', () => {
    const notes = [{}, {}] as never[];
    const s = { startedAt: new Date(2027, 0, 2, 9, 5).toISOString(), startMidi: 58, breaths: [{ durationSamples: 1_000_000, notes }, { durationSamples: 500_000, notes: notes.slice(1) }] };
    expect(recordSummary(s)).toEqual({ date: '2027/1/2 09:05', detail: 'G4（ソ）から・3音', bytes: 3_000_000 });
    expect(megabytes(3_000_000)).toBe('3.0 MB');
    expect(megabytes(20_000)).toBe('0.1 MB');
  });
  it('音が分からないとき', () => {
    expect(noteName(null)).toEqual({ letter: '不明', solfege: '', written: '', concert: '' });
  });
});
