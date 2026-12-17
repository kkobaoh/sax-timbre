import { describe, expect, it } from 'vitest';
import { clippedTakes, fromPcm16, toPcm16 } from './recording.ts';

describe('録音', () => {
  it('16bit PCM に変換して戻せる', () => {
    const x = new Float32Array([0, 0.5, -0.5, 1.2, -1.2]);
    const y = fromPcm16(toPcm16(x));
    expect(Array.from(y).map((v) => Number(v.toFixed(4)))).toEqual([0, 0.5, -0.5, 1, -1]);
  });
  it('音割れのあったテイクの番号', () => {
    const x = new Float32Array(30);
    x[25] = -1;
    expect(clippedTakes(x, [{ start: 0, end: 10 }, { start: 20, end: 30 }])).toEqual([2]);
  });
});
