/**
 * メトロノームのクリック音と、マイクに入ったクリック音の除去（14-metronome.md §14.3、§14.6）。
 * クリックの成分を、サックスの分析に使わない狭い帯域（CLICK_BAND）に収め、入力からその帯域だけを取り除く。
 */
import { CLIP_THRESHOLD } from '../audio/level.ts';

/** 取り除く帯域（Hz）。いちばん高いラ（記譜A5、A=442 で約525 Hz）の 15.5 倍＝約8,143 Hz より上に置く */
export const CLICK_BAND = { low: 8400, high: 9600 } as const;
/** 帯域の外側で、元の大きさに戻るまでの幅（Hz） */
const TRANSITION_HZ = 250;
const ATTENUATION_DB = 60;

const CLICK = {
  accent: { hz: 9300, seconds: 0.028, peak: 1 },
  normal: { hz: 8700, seconds: 0.016, peak: 0.6 },
} as const;

/** 1拍分の音。ハン窓で滑らかに立ち上げて下げ、帯域の外に成分が漏れないようにする */
export function clickSamples(fs: number, accent: boolean): Float32Array {
  const { hz, seconds, peak } = accent ? CLICK.accent : CLICK.normal;
  const n = Math.round(seconds * fs);
  return Float32Array.from({ length: n }, (_, i) => peak * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))) * Math.sin((2 * Math.PI * hz * i) / fs));
}

/** 第1種の0次変形ベッセル関数（カイザー窓用） */
function bessel0(x: number): number {
  let sum = 1, term = 1;
  for (let k = 1; term > 1e-10 * sum; k++) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
  }
  return sum;
}

/** CLICK_BAND を取り除く直線位相 FIR（カイザー窓）。奇数長で左右対称。帯域を扱えないサンプルレートなら null */
export function clickBandStop(fs: number): Float64Array | null {
  if (fs / 2 <= CLICK_BAND.high + TRANSITION_HZ) return null;
  const beta = 0.1102 * (ATTENUATION_DB - 8.7);
  const half = Math.ceil((ATTENUATION_DB - 8) / (2.285 * ((2 * Math.PI * TRANSITION_HZ) / fs)) / 2);
  // 遷移の中央を、帯域の端から外側へ幅の半分だけずらす
  const lo = (CLICK_BAND.low - TRANSITION_HZ / 2) / fs;
  const hi = (CLICK_BAND.high + TRANSITION_HZ / 2) / fs;
  const h = new Float64Array(2 * half + 1);
  for (let k = -half; k <= half; k++) {
    const pass = k === 0 ? 2 * (hi - lo) : (Math.sin(2 * Math.PI * hi * k) - Math.sin(2 * Math.PI * lo * k)) / (Math.PI * k);
    h[k + half] = (k === 0 ? 1 : 0) - pass * (bessel0(beta * Math.sqrt(1 - (k / half) ** 2)) / bessel0(beta));
  }
  return h;
}

/**
 * 続けて届く音声からクリックを取り除く。
 * 除去しないときも同じだけ遅らせて返すので、途中で切り替えても音はつながる
 */
export class ClickRemover {
  private readonly h: Float64Array | null;
  /** 直前までの入力（フィルターの長さ − 1 点） */
  private tail: Float32Array;

  constructor(fs: number) {
    this.h = clickBandStop(fs);
    this.tail = new Float32Array(this.h ? this.h.length - 1 : 0);
  }

  /** 出力の遅れ（点） */
  get delay(): number {
    return this.tail.length / 2;
  }

  process(input: Float32Array, remove: boolean): Float32Array {
    const h = this.h;
    if (!h) return input;
    const half = this.delay;
    const x = new Float32Array(this.tail.length + input.length);
    x.set(this.tail);
    x.set(input, this.tail.length);
    this.tail = x.slice(input.length);
    if (!remove) return x.slice(half, half + input.length);

    const out = new Float32Array(input.length);
    for (let i = 0; i < out.length; i++) {
      const c = i + half;
      let y = h[half]! * x[c]!;
      for (let k = 1; k <= half; k++) y += h[half + k]! * (x[c - k]! + x[c + k]!);
      out[i] = keepClipping(x[c]!, y);
    }
    return out;
  }
}

/** 音割れの判定は元の音で決まるようにする（除去で波形の頭が動き、割れを見落としたり、割れていないのに割れと出たりしないように） */
function keepClipping(raw: number, y: number): number {
  if (Math.abs(raw) >= CLIP_THRESHOLD) return Math.sign(raw) * Math.min(1, Math.max(CLIP_THRESHOLD + 1e-4, Math.sign(raw) * y));
  const max = CLIP_THRESHOLD - 1e-4;
  return Math.min(max, Math.max(-max, y));
}
