/**
 * メトロノームの音と、マイクに入ったその音の除去（14-metronome.md §14.3、§14.6）。
 * マイクを使う場面の音は、サックスの分析に使わない高さ（CLICK_LOW_HZ 以上）だけで作り、入力からその高さを取り除く。
 */
import { CLIP_THRESHOLD } from '../audio/level.ts';

/** 音の種類。wood：木をたたいたような音（マイクを使わない場面）、shaker：シェイカーのような音（マイクから取り除ける） */
export type ClickSound = 'wood' | 'shaker';

/** これより上を取り除く（Hz）。いちばん高いラ（記譜A5、A=442 で約525 Hz）の 15.5 倍＝約8,143 Hz より上に置く */
export const CLICK_LOW_HZ = 8400;
/** 元の大きさのまま残す高さの上端から CLICK_LOW_HZ までの幅（Hz） */
const TRANSITION_HZ = 250;
const ATTENUATION_DB = 60;

/** 1拍分の音（振幅は最大1） */
export function clickSamples(fs: number, accent: boolean, sound: ClickSound): Float32Array {
  return sound === 'wood' ? wood(fs, accent) : shaker(fs, accent);
}

/** attack 秒で滑らかに立ち上がり、そこから tau 秒ごとに 1/e に小さくなって、最後の25%で0になる */
function envelope(i: number, n: number, fs: number, attackSec: number, tau: number): number {
  const attack = attackSec * fs;
  const body = i < attack ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attack) : Math.exp(-(i - attack) / (tau * fs));
  const left = (n - 1 - i) / (0.25 * n);
  return body * (left < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * left) : 1);
}

function normalize(x: Float64Array, peak: number): Float32Array {
  const max = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  return Float32Array.from(x, (v) => (v / max) * peak);
}

function wood(fs: number, accent: boolean): Float32Array {
  const hz = accent ? 1050 : 790;
  const n = Math.round(0.09 * fs);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = (2 * Math.PI * hz * i) / fs;
    // 高い成分は早く消え、当たった感じだけを残す
    x[i] = envelope(i, n, fs, 0.001, 0.016) * (Math.sin(w) + 0.35 * Math.exp(-i / (0.004 * fs)) * Math.sin(2.7 * w));
  }
  return normalize(x, accent ? 1 : 0.7);
}

/** やわらかい「シャッ」：雑音をゆっくり立ち上げ、上のほうの高さほど弱くして角を取る */
function shaker(fs: number, accent: boolean): Float32Array {
  const n = Math.round((accent ? 0.12 : 0.08) * fs);
  const soft = 1 - Math.exp((Math.log(1 - 0.35) * 48000) / fs); // 48 kHz で 0.35 にあたる丸め方
  // 毎回同じ音になるよう、乱数は種を決めて作る
  let seed = 7, y1 = 0, y2 = 0;
  const noise = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    y1 += soft * (seed / 2 ** 31 - 1 - y1);
    y2 += soft * (y1 - y2);
    noise[i] = y2 * envelope(i, n, fs, accent ? 0.014 : 0.01, accent ? 0.022 : 0.013);
  }
  // CLICK_LOW_HZ より下を取り除く（元の音 − 低い成分）
  const h = lowPass(fs, CLICK_LOW_HZ, CLICK_LOW_HZ + 1000, 70);
  const half = (h.length - 1) / 2;
  const x = new Float64Array(n + 2 * half);
  for (let i = 0; i < x.length; i++) {
    let y = noise[i - half] ?? 0;
    for (let k = 0; k < h.length; k++) y -= h[k]! * (noise[i - k] ?? 0);
    x[i] = y;
  }
  return normalize(x, accent ? 0.85 : 0.6);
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

/** pass Hz までを残し、stop Hz から上を取り除く直線位相 FIR（カイザー窓）。奇数長で左右対称 */
function lowPass(fs: number, pass: number, stop: number, attenuationDb: number): Float64Array {
  const beta = 0.1102 * (attenuationDb - 8.7);
  const half = Math.ceil((attenuationDb - 8) / (2.285 * ((2 * Math.PI * (stop - pass)) / fs)) / 2);
  const cut = (pass + stop) / 2 / fs;
  const h = new Float64Array(2 * half + 1);
  for (let k = -half; k <= half; k++) {
    const ideal = k === 0 ? 2 * cut : Math.sin(2 * Math.PI * cut * k) / (Math.PI * k);
    h[k + half] = ideal * (bessel0(beta * Math.sqrt(1 - (k / half) ** 2)) / bessel0(beta));
  }
  return h;
}

/** マイクの音声から shaker の高さを取り除くフィルター。その高さがそもそも入らないサンプルレートなら null */
export function clickRemovalFilter(fs: number): Float64Array | null {
  return fs / 2 <= CLICK_LOW_HZ ? null : lowPass(fs, CLICK_LOW_HZ - TRANSITION_HZ, CLICK_LOW_HZ, ATTENUATION_DB);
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
    this.h = clickRemovalFilter(fs);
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
