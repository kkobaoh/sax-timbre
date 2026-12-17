/** 音量メーターと音割れの判定（04-audio-pipeline.md §4.3） */

/** |x| がこの値以上のサンプルが1つでもあれば音割れ */
export const CLIP_THRESHOLD = 0.99;
/** 無音（0）を dBFS で表すときの下限 */
export const MIN_DBFS = -120;

export type Level = {
  /** 最大絶対値（0〜） */
  peak: number;
  /** RMS の dBFS（20·log10(rms)）。無音は MIN_DBFS */
  rmsDb: number;
  /** 音割れのサンプルを含むか */
  clipped: boolean;
};

export function toDbfs(amplitude: number): number {
  if (amplitude <= 0) return MIN_DBFS;
  return Math.max(MIN_DBFS, 20 * Math.log10(amplitude));
}

export function measureLevel(samples: Float32Array): Level {
  let peak = 0;
  let sumSq = 0;
  for (const x of samples) {
    const a = Math.abs(x);
    if (a > peak) peak = a;
    sumSq += x * x;
  }
  const rms = samples.length === 0 ? 0 : Math.sqrt(sumSq / samples.length);
  return { peak, rmsDb: toDbfs(rms), clipped: peak >= CLIP_THRESHOLD };
}
