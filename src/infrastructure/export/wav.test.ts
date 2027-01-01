import { describe, expect, it } from 'vitest';
import { toPcm16 } from '../../domain/model/recording.ts';
import { decodeWav16, encodeWav16, wavHeader16 } from './wav.ts';

describe('WAV', () => {
  it('ヘッダが正しい（44バイト、PCM、モノラル、16bit）', () => {
    const bytes = encodeWav16(new Float32Array(10), 44100);
    const v = new DataView(bytes.buffer);
    expect(bytes.length).toBe(44 + 20);
    expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe('RIFF');
    expect(v.getUint32(4, true)).toBe(36 + 20);
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint32(28, true)).toBe(88200);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(20);
  });

  it('ヘッダと16bitの音声をつなぐと、まとめて書いたものと同じ', () => {
    const src = Float32Array.from({ length: 100 }, (_, i) => Math.sin(i / 7));
    const pcm = new Uint8Array(toPcm16(src));
    expect([...wavHeader16(pcm.length, 48000), ...pcm]).toEqual([...encodeWav16(src, 48000)]);
  });

  it('書いて読むと、16bitの量子化誤差の範囲で元に戻る', () => {
    const src = Float32Array.from({ length: 480 }, (_, i) => 0.8 * Math.sin(i / 7));
    const { sampleRate, channels, samples } = decodeWav16(encodeWav16(src, 48000));
    expect(sampleRate).toBe(48000);
    expect(channels).toBe(1);
    expect(samples).toHaveLength(480);
    for (let i = 0; i < src.length; i++) expect(Math.abs(samples[i]! - src[i]!)).toBeLessThan(1 / 32767);
  });

  it('±1を超える値は丸める', () => {
    const { samples } = decodeWav16(encodeWav16(new Float32Array([1.5, -1.5, 1, -1]), 8000));
    expect(Array.from(samples)).toEqual([1, -1, 1, -1]);
  });

  it('WAVでなければエラー', () => {
    expect(() => decodeWav16(new Uint8Array(44))).toThrow('WAVではありません');
  });
});
