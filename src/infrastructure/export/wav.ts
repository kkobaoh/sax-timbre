/** WAV（RIFF、PCM 16bit、モノラル）の書き出しと読み込み。純粋関数 */

/** 音声の前に置く44バイトのヘッダ。dataBytes は音声のバイト数 */
export function wavHeader16(dataBytes: number, sampleRate: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(44);
  const v = new DataView(buf);
  const ascii = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // モノラル
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, dataBytes, true);
  return new Uint8Array(buf);
}

/** −1〜1 の音声を16bit PCMのWAVにする。±1を超える値は丸める */
export function encodeWav16(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2;
  const out = new Uint8Array(44 + dataBytes);
  out.set(wavHeader16(dataBytes, sampleRate));
  const v = new DataView(out.buffer);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i] ?? 0));
    v.setInt16(44 + i * 2, Math.round(x < 0 ? x * 0x8000 : x * 0x7fff), true);
  }
  return out;
}

export type DecodedWav = { sampleRate: number; channels: number; samples: Float32Array };

/** 16bit PCM のWAVを読む（複数チャンネルなら最初のチャンネル）。テストと将来の読み込み用 */
export function decodeWav16(bytes: Uint8Array): DecodedWav {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (off: number) => String.fromCharCode(...bytes.subarray(off, off + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('WAVではありません');
  let off = 12;
  let fmt: { channels: number; sampleRate: number; bits: number } | null = null;
  while (off + 8 <= bytes.length) {
    const id = tag(off);
    const size = v.getUint32(off + 4, true);
    const body = off + 8;
    if (id === 'fmt ') {
      if (v.getUint16(body, true) !== 1) throw new Error('PCM以外は読めません');
      fmt = { channels: v.getUint16(body + 2, true), sampleRate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
    } else if (id === 'data') {
      if (!fmt) throw new Error('fmt がありません');
      if (fmt.bits !== 16) throw new Error('16bit以外は読めません');
      const frames = Math.floor(size / 2 / fmt.channels);
      const samples = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        const x = v.getInt16(body + i * 2 * fmt.channels, true);
        samples[i] = x < 0 ? x / 0x8000 : x / 0x7fff;
      }
      return { sampleRate: fmt.sampleRate, channels: fmt.channels, samples };
    }
    off = body + size + (size % 2);
  }
  throw new Error('data がありません');
}
