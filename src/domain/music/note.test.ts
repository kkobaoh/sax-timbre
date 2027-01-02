import { describe, expect, it } from 'vitest';
import { labelForConcert, practiceNoteLabel } from './noteName.ts';
import { centsBetween, concertMidi, targetHz, WRITTEN_NOTES } from './note.ts';

describe('アルトサックスの音（記譜）から実音の高さを求める', () => {
  it('記譜音は長6度（9半音）高い', () => {
    expect(concertMidi('D4')).toBe(53); // F3
    expect(concertMidi('G4')).toBe(58); // B♭3
    expect(concertMidi('A5')).toBe(72); // C5
  });

  it('A=440 Hz で元仕様の周波数表と一致する', () => {
    expect(targetHz('D4', 440)).toBeCloseTo(174.61, 2);
    expect(targetHz('G4', 440)).toBeCloseTo(233.08, 2);
    expect(targetHz('A5', 440)).toBeCloseTo(523.25, 2);
  });

  it('基準ピッチを変えると目標の高さも比例して変わる', () => {
    expect(targetHz('G4', 442)).toBeCloseTo(234.14, 2);
  });

  it('使える音は低いレ・真ん中のソ・高いラの3つ', () => {
    expect(WRITTEN_NOTES).toEqual(['D4', 'G4', 'A5']);
  });
});

describe('セント', () => {
  it('同じ周波数なら0、1オクターブ上なら1200', () => {
    expect(centsBetween(440, 440)).toBe(0);
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 10);
  });

  it('A=442 は A=440 より約7.85セント高い（E-16の前提）', () => {
    expect(centsBetween(442, 440)).toBeCloseTo(7.85, 2);
  });
});

describe('音名の表記', () => {
  it('実音 B♭3 は記譜 ソ（G4）', () => {
    expect(labelForConcert(58)).toEqual({ letter: 'G', solfege: 'ソ', written: 'G4', concert: 'B♭3' });
  });
  it('練習する音の表記', () => {
    expect(practiceNoteLabel('G4')).toBe('真ん中のソ（G4／実音 B♭3）');
    expect(practiceNoteLabel('D4')).toBe('低いレ（D4／実音 F3）');
    expect(practiceNoteLabel('A5')).toBe('高いラ（A5／実音 C5）');
  });
});
