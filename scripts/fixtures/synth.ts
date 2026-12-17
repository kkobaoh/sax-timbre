/** E2E用の合成音。値はすべて既知にする（09-testing.md） */
export type ToneSpec = {
  f0: number;
  seconds: number;
  /** 第1倍音から順の相対振幅（dB）。省略時は −6 dB/次 */
  harmonicsDb?: number[];
  /** 全体のピーク振幅（0〜1） */
  peak?: number;
  /** ホワイトノイズの大きさ（ピークに対するdB）。省略時はなし */
  noiseDb?: number;
};

export function tone(spec: ToneSpec, fs: number, seed = 1): Float32Array {
  const n = Math.round(spec.seconds * fs);
  const hdb = spec.harmonicsDb ?? Array.from({ length: 15 }, (_, i) => -6 * i);
  const amps = hdb.map((d) => 10 ** (d / 20));
  const out = new Float32Array(n);
  let max = 0;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    let y = 0;
    for (let h = 0; h < amps.length; h++) {
      const f = spec.f0 * (h + 1);
      if (f < fs / 2) y += amps[h]! * Math.sin(2 * Math.PI * f * t);
    }
    out[i] = y;
    max = Math.max(max, Math.abs(y));
  }
  const peak = spec.peak ?? 0.5;
  const fade = Math.round(0.02 * fs); // 20 msのフェードでクリック音を防ぐ
  let s = seed;
  const noiseAmp = spec.noiseDb === undefined ? 0 : peak * 10 ** (spec.noiseDb / 20);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - 1 - i) / fade);
    s = (s * 1103515245 + 12345) % 2147483648;
    const noise = noiseAmp * ((s / 2147483648) * 2 - 1);
    out[i] = (out[i]! / max) * peak * env + noise;
  }
  return out;
}

export function silence(seconds: number, fs: number): Float32Array {
  return new Float32Array(Math.round(seconds * fs));
}

export function concat(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** 基準ピッチ a4 での MIDI 番号の周波数 */
export const hz = (midi: number, a4 = 442) => a4 * 2 ** ((midi - 69) / 12);

/** gain 倍して ±1 で切る（音割れの再現） */
export function hardClip(samples: Float32Array, gain: number): Float32Array {
  return samples.map((x) => Math.max(-1, Math.min(1, x * gain)));
}
