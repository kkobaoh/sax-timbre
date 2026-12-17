/** 単体テスト用の合成波形（09-testing.md §9.3）。本体からは読み込まない */
export type HarmonicToneSpec = {
  f0: number;
  fs: number;
  seconds: number;
  /** 第1倍音から順の相対振幅（dB）。省略時は −6 dB/次 ×15 */
  amplitudesDb?: number[];
  phases?: number[];
  /** ピーク振幅（全倍音の振幅の和に対する比ではなく、最終的な最大値）。省略時0.5 */
  peak?: number;
  /** ホワイトノイズのRMS（dBFS） */
  noiseDb?: number;
  pitchVibrato?: { cents: number; hz: number };
  levelTremolo?: { db: number; hz: number };
  seed?: number;
  /** 始めと終わりのフェード（秒）。クリック音を防ぐ。省略時0 */
  fadeSec?: number;
};

export function harmonicTone(s: HarmonicToneSpec): Float32Array {
  const n = Math.round(s.seconds * s.fs);
  const amps = (s.amplitudesDb ?? Array.from({ length: 15 }, (_, i) => -6 * i)).map((d) => 10 ** (d / 20));
  const out = new Float32Array(n);
  const phase = amps.map((_, i) => s.phases?.[i] ?? 0);
  let base = 0; // 基音の位相（ビブラートのため積分する）
  let max = 0;
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / s.fs;
    const f = s.pitchVibrato ? s.f0 * 2 ** ((s.pitchVibrato.cents * Math.sin(2 * Math.PI * s.pitchVibrato.hz * t)) / 1200) : s.f0;
    base += (2 * Math.PI * f) / s.fs;
    let y = 0;
    for (let h = 0; h < amps.length; h++) {
      if (f * (h + 1) < s.fs / 2) y += amps[h]! * Math.sin((h + 1) * base + phase[h]!);
    }
    if (s.levelTremolo) y *= 10 ** ((s.levelTremolo.db * Math.sin(2 * Math.PI * s.levelTremolo.hz * t)) / 20);
    raw[i] = y;
    max = Math.max(max, Math.abs(y));
  }
  const peak = s.peak ?? 0.5;
  let seed = s.seed ?? 1;
  const noiseRms = s.noiseDb === undefined ? 0 : 10 ** (s.noiseDb / 20);
  for (let i = 0; i < n; i++) {
    let noise = 0;
    if (noiseRms > 0) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      noise = noiseRms * Math.sqrt(3) * ((seed / 2147483648) * 2 - 1); // 一様分布：RMS = 振幅/√3
    }
    const fade = s.fadeSec ? Math.min(1, i / (s.fadeSec * s.fs), (n - 1 - i) / (s.fadeSec * s.fs)) : 1;
    out[i] = (raw[i]! / max) * peak * fade + noise;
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

export const cents = (f: number, ref: number) => 1200 * Math.log2(f / ref);
