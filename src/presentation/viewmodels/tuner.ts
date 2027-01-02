import { readingFor, type Judgement } from '../../domain/tuner/realtimeTuner.ts';

const JUDGEMENT_TEXT: Record<Judgement, string> = {
  'in-tune': '合っています',
  'slightly-high': '少し高い',
  'slightly-low': '少し低い',
  high: '高い',
  low: '低い',
};

export type TunerView =
  | { kind: 'silent' }
  | {
      kind: 'note';
      letter: string;
      solfege: string;
      concert: string;
      centsText: string;
      cents: number;
      judgement: Judgement;
      judgementText: string;
      /** 針の位置（0〜1、−50〜+50セント） */
      needle: number;
    };

/** 符号つきの数（マイナスは全角の記号） */
export function signed(c: number, digits = 0): string {
  const v = Number(c.toFixed(digits));
  const sign = v > 0 ? '+' : v < 0 ? '−' : '±';
  return `${sign}${Math.abs(v).toFixed(digits)}`;
}

export const formatCents = (c: number, digits = 0): string => `${signed(c, digits)} セント`;

export function tunerView(hz: number | null, a4Hz: number): TunerView {
  if (hz === null) return { kind: 'silent' };
  const r = readingFor(hz, a4Hz);
  return {
    kind: 'note',
    letter: r.label.letter,
    solfege: r.label.solfege,
    concert: r.label.concert,
    cents: r.cents,
    centsText: signed(r.cents),
    judgement: r.judgement,
    judgementText: JUDGEMENT_TEXT[r.judgement],
    needle: Math.min(1, Math.max(0, (r.cents + 50) / 100)),
  };
}

/** 直近 seconds 秒の軌跡（最も近い半音からのセント。無効は null で線を切る） */
export function recentTrace(points: { t: number; hz: number | null }[], now: number, a4Hz: number, seconds = 5): { t: number; cents: number | null }[] {
  return points
    .filter((p) => p.t > now - seconds)
    .map((p) => ({ t: p.t - (now - seconds), cents: p.hz === null ? null : readingFor(p.hz, a4Hz).cents }));
}
