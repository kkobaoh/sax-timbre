/**
 * E2E用の合成WAVを tests/fixtures/ に作る（生成物はコミットしない）。
 * 実行：npm run fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { encodeWav16 } from './wav.ts';
import { concat, hardClip, hz, silence, tone } from './synth.ts';

const FS = 48000;
const OUT = path.resolve(import.meta.dirname, '../../tests/fixtures');
const BB3 = 58; // 実音B♭3＝真ん中のソ（記譜G4）

const fixtures: Record<string, Float32Array> = {
  // E-01、M0の疑似マイク確認：無音2秒＋持続音10秒
  'tone-10s.wav': concat(silence(2, FS), tone({ f0: hz(BB3), seconds: 10, noiseDb: -50 }, FS)),
  // E-02：振幅を2倍にして±1で切った（飽和した）持続音
  'clip.wav': concat(silence(2, FS), hardClip(tone({ f0: hz(BB3), seconds: 10, peak: 1 }, FS), 2)),
};

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries(fixtures)) {
  writeFileSync(path.join(OUT, name), encodeWav16(samples, FS));
  console.log(`${name}  ${(samples.length / FS).toFixed(2)} s`);
}
