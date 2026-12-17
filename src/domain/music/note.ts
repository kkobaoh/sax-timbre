/** 練習に使う音（記譜）。低いレ・真ん中のソ・高いラ */
export const WRITTEN_NOTES = ['D4', 'G4', 'A5'] as const;
export type WrittenNote = (typeof WRITTEN_NOTES)[number];

const WRITTEN_MIDI: Record<WrittenNote, number> = { D4: 62, G4: 67, A5: 81 };

/** アルトサックス（E♭管）の実音は記譜音より長6度（9半音）低い */
export const ALTO_TRANSPOSITION_SEMITONES = -9;

export function concertMidi(note: WrittenNote): number {
  return WRITTEN_MIDI[note] + ALTO_TRANSPOSITION_SEMITONES;
}

/** MIDI番号の周波数。a4Hz は基準ピッチ（A4の周波数） */
export function midiToHz(midi: number, a4Hz: number): number {
  return a4Hz * 2 ** ((midi - 69) / 12);
}

/** 指定した音（記譜）の実音の目標周波数 */
export function targetHz(note: WrittenNote, a4Hz: number): number {
  return midiToHz(concertMidi(note), a4Hz);
}

/** f が reference より何セント高いか */
export function centsBetween(f: number, reference: number): number {
  return 1200 * Math.log2(f / reference);
}
