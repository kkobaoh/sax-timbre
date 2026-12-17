/** 表示用の書式 */

/** 経過秒を m:ss で（切り捨て） */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 長さを「4.0 秒」の形で */
export function formatSeconds(seconds: number): string {
  return `${seconds.toFixed(1)} 秒`;
}

/** dBFS を「−18 dBFS」の形で（マイナスは全角の記号） */
export function formatDbfs(db: number): string {
  const r = Math.round(db);
  return `${r < 0 ? '−' : ''}${Math.abs(r)} dBFS`;
}

/** メーターの長さ（0〜1）。−60 dBFS を0、0 dBFS を1 */
export function meterFraction(db: number, floor = -60): number {
  return Math.min(1, Math.max(0, (db - floor) / -floor));
}
