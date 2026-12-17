/**
 * E2Eで書き出したWAVの基音を確かめるための推定（正規化自己相関＋放物線補間）。
 * アプリのYIN（M1b）とは独立に、テスト側で持つ。
 */
export function estimatePitch(samples: Float32Array, fs: number, minHz = 100, maxHz = 1000): number {
  const minLag = Math.floor(fs / maxHz);
  const maxLag = Math.ceil(fs / minHz);
  const n = samples.length - maxLag;
  if (n <= 0) throw new Error('音声が短すぎます');
  const r = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0, e1 = 0, e2 = 0;
    for (let i = 0; i < n; i++) {
      const a = samples[i]!, b = samples[i + lag]!;
      s += a * b; e1 += a * a; e2 += b * b;
    }
    r[lag] = s / Math.sqrt(e1 * e2 || 1);
  }
  // 最大値の0.9倍を超える最初の山（オクターブ下の誤りを防ぐ）
  let best = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) if (r[lag]! > r[best]!) best = lag;
  const threshold = 0.9 * r[best]!;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (r[lag]! >= threshold && r[lag]! >= r[lag - 1]! && r[lag]! >= r[lag + 1]!) { best = lag; break; }
  }
  const y0 = r[best - 1]!, y1 = r[best]!, y2 = r[best + 1]!;
  const shift = (y0 - y2) / (2 * (y0 - 2 * y1 + y2));
  return fs / (best + (Number.isFinite(shift) ? shift : 0));
}

export const cents = (f: number, ref: number) => 1200 * Math.log2(f / ref);

/** RMS が最大の区間の中央から seconds 秒を取り出す（音の入っている部分を使うため） */
export function loudestSection(samples: Float32Array, fs: number, seconds: number): Float32Array {
  const win = Math.round(0.1 * fs);
  let bestStart = 0, bestRms = -1;
  for (let i = 0; i + win <= samples.length; i += win) {
    let s = 0;
    for (let k = i; k < i + win; k++) s += samples[k]! ** 2;
    if (s > bestRms) { bestRms = s; bestStart = i; }
  }
  const len = Math.min(samples.length, Math.round(seconds * fs));
  const start = Math.max(0, Math.min(samples.length - len, bestStart + win / 2 - len / 2));
  return samples.subarray(start, start + len);
}
