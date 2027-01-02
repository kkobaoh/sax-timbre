/** 音名の表記（D12：「ソ（G4）／実音 B♭3」） */
import { ALTO_TRANSPOSITION_SEMITONES, type WrittenNote, concertMidi } from './note.ts';

const LETTERS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'] as const;
const SOLFEGE = ['ド', 'ド♯', 'レ', 'ミ♭', 'ミ', 'ファ', 'ファ♯', 'ソ', 'ソ♯', 'ラ', 'シ♭', 'シ'] as const;

export function pitchLetter(midi: number): string {
  return LETTERS[((midi % 12) + 12) % 12]!;
}

export function letterName(midi: number): string {
  return `${pitchLetter(midi)}${Math.floor(midi / 12) - 1}`;
}

export function solfegeName(midi: number): string {
  return SOLFEGE[((midi % 12) + 12) % 12]!;
}

/** letter：英語の音名（オクターブなし）。シは B、シ♭は B♭ */
export type NoteLabel = { letter: string; solfege: string; written: string; concert: string };

/** 実音のMIDI番号から、記譜音（ドレミ・英語）と実音の表記 */
export function labelForConcert(concert: number): NoteLabel {
  const written = concert - ALTO_TRANSPOSITION_SEMITONES;
  return { letter: pitchLetter(written), solfege: solfegeName(written), written: letterName(written), concert: letterName(concert) };
}

const PRACTICE_NAME: Record<WrittenNote, string> = { D4: '低いレ', G4: '真ん中のソ', A5: '高いラ' };

export function practiceNoteLabel(note: WrittenNote): string {
  const l = labelForConcert(concertMidi(note));
  return `${PRACTICE_NAME[note]}（${l.written}／実音 ${l.concert}）`;
}

export function practiceNoteName(note: WrittenNote): string {
  return PRACTICE_NAME[note];
}
