const cache = new Map<number, Float64Array>();

/** ハン窓（周期形ではなく対称形） */
export function hann(n: number): Float64Array {
  let w = cache.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    cache.set(n, w);
  }
  return w;
}
