/** 保存するエンティティ（07 §7.1） */
import type { WrittenNote } from '../music/note.ts';
import type { Take } from '../segmentation/segmenter.ts';
import type { MicSettings } from './mic.ts';
import type { SegmentationParams } from './params.ts';

export type Setting = {
  id: string;
  name: string;
  mouthpiece: string;
  reed: { brand: string; strength: string; useCount: number };
  ligature: string;
  memo: string;
  createdAt: string;
  updatedAt: string;
};

export type PlayingStyle = { id: string; name: string; memo: string; createdAt: string };

export type Recording = {
  id: string;
  createdAt: string;
  note: WrittenNote;
  settingId: string | null;
  playingStyleId: string | null;
  performer: 'self' | 'other';
  source: 'mic' | 'builtin' | 'import';
  sameCondition: boolean;
  sampleRate: number;
  durationSamples: number;
  audioId: string;
  takes: Take[];
  segmentationParams: SegmentationParams;
  /** 録音開始直前のフレームのレベル（dBFS、10 msごと、最大1秒）。区切り直しの背景音に使う */
  preRollFrameDb: number[] | null;
  referencePitchHz: number;
  mic: MicSettings | null;
  clipped: { any: boolean; takes: number[] };
  dropouts: number;
  memo: string;
  appVersion: string;
};

export type AudioData = { id: string; sampleRate: number; pcm16: ArrayBuffer };

/** −1〜1 を 16bit PCM に（±1を超える値は丸める） */
export function toPcm16(samples: Float32Array): ArrayBuffer {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]!));
    out[i] = Math.round(x < 0 ? x * 0x8000 : x * 0x7fff);
  }
  return out.buffer;
}

export function fromPcm16(pcm: ArrayBuffer): Float32Array {
  const v = new Int16Array(pcm);
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i]! < 0 ? v[i]! / 0x8000 : v[i]! / 0x7fff;
  return out;
}

/** 区切ったテイクのうち、音割れのあったテイクの番号（1から） */
export function clippedTakes(samples: Float32Array, takes: Take[], threshold = 0.99): number[] {
  return takes.flatMap((t, i) => {
    for (let k = t.start; k < t.end; k++) if (Math.abs(samples[k]!) >= threshold) return [i + 1];
    return [];
  });
}
