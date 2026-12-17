import { toDbfs } from '../audio/level.ts';

/** x[start, start+len) の RMS（dBFS） */
export function rmsDb(x: ArrayLike<number>, start = 0, len = x.length - start): number {
  let s = 0;
  const end = Math.min(x.length, start + len);
  for (let i = start; i < end; i++) s += x[i]! * x[i]!;
  return toDbfs(Math.sqrt(s / Math.max(1, end - start)));
}
