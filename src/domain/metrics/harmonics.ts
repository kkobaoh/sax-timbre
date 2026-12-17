/** 倍音のエネルギー・倍音バランス・明るさ・息の成分（05 §5.2） */

export const HARMONIC_COUNT = 15;

/** パワースペクトル p（k=0..N/2）から、周波数範囲 [lo, hi] のエネルギー */
export function bandEnergy(p: Float64Array, fs: number, n: number, lo: number, hi: number): number {
  const k0 = Math.max(0, Math.ceil((lo * n) / fs));
  const k1 = Math.min(p.length - 1, Math.floor((hi * n) / fs));
  let e = 0;
  for (let k = k0; k <= k1; k++) e += p[k]!;
  return e;
}

/** 第1〜15倍音のエネルギー E_n（n·f0 ± bandwidth·f0） */
export function harmonicEnergies(p: Float64Array, fs: number, n: number, f0: number, bandwidth = 0.2, count = HARMONIC_COUNT): number[] {
  return Array.from({ length: count }, (_, i) => {
    const c = (i + 1) * f0;
    return bandEnergy(p, fs, n, c - bandwidth * f0, c + bandwidth * f0);
  });
}

/** 倍音バランス H_n（全倍音の合計に対する dB、下限 floorDb） */
export function harmonicBalanceDb(energies: number[], floorDb = -80): number[] {
  const total = energies.reduce((a, b) => a + b, 0);
  return energies.map((e) => (total > 0 && e > 0 ? Math.max(floorDb, 10 * Math.log10(e / total)) : floorDb));
}

/** 明るさ B = Σ n·a_n / Σ a_n（a_n = √E_n） */
export function brightness(energies: number[]): number {
  let num = 0, den = 0;
  energies.forEach((e, i) => {
    const a = Math.sqrt(Math.max(0, e));
    num += (i + 1) * a;
    den += a;
  });
  return den > 0 ? num / den : 0;
}

/** 息の成分 HNR = 10·log10(E_harm / max(E_band − E_harm, ε))、上限 maxDb */
export function hnrDb(eHarm: number, eBand: number, maxDb = 60): number {
  if (eHarm <= 0) return -maxDb;
  const noise = Math.max(eBand - eHarm, eHarm * 10 ** (-maxDb / 10));
  return Math.min(maxDb, 10 * Math.log10(eHarm / noise));
}
