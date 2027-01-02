/**
 * E2E用の合成WAVを tests/fixtures/ に作る（生成物はコミットしない）。
 * 実行：npm run fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { encodeWav16 } from './wav.ts';
import { harmonicTone, slurredTone, type HarmonicToneSpec } from '../../src/domain/testing/synth.ts';
import { clickSamples } from '../../src/domain/metronome/click.ts';
import { concat, hardClip, hz, silence, tone } from './synth.ts';

const FS = 48000;
const OUT = path.resolve(import.meta.dirname, '../../tests/fixtures');
const BB3 = 58; // 実音B♭3＝真ん中のソ（記譜G4）

/**
 * 既定の音：実音B♭3（A=442）、−6 dB/次、ノイズ −50 dB（ピーク0.4に対して約 −58 dBFS）。
 * ピーク0.4（約 −8 dBFS）は、上限まで6 dB以上の余裕がある「余裕あり」の大きさ
 */
const note = (seconds: number, extra: Partial<HarmonicToneSpec> = {}) =>
  harmonicTone({ f0: hz(BB3), fs: FS, seconds, peak: 0.4, noiseDb: -58, fadeSec: 0.02, ...extra });

/** 無音2秒＋（音5秒＋無音1.5秒）×3 */
const threeTakes = (extra: Partial<HarmonicToneSpec> = {}) =>
  concat(silence(2, FS), ...[0, 1, 2].flatMap((i) => [note(5, { seed: i + 1, ...extra }), silence(1.5, FS)]));

/** E-19：既知の倍音比 */
export const KNOWN_HARMONICS_DB = [0, -3, -8, -12, -6, -20, -25, -15, -30, -35, -38, -40, -45, -50, -55];

/** 0.5秒ごとのクリック（スマホのスピーカーからマイクに入った音の代わり） */
const withClicks = (x: Float32Array): Float32Array => {
  const y = x.slice();
  const click = clickSamples(FS, true);
  for (let at = 0; at + click.length < y.length; at += FS / 2) click.forEach((v, i) => { y[at + i]! += 0.2 * v; });
  return y;
};

/** つなげて吹く：実音 MIDI 番号を1音 sec 秒ずつ。cents は音ごとのずれ */
const slur = (midis: number[], sec: number, cents: number[] = []) =>
  slurredTone({
    fs: FS, seconds: midis.length * sec, peak: 0.4, noiseDb: -62,
    hzAt: (t) => {
      const k = Math.min(midis.length - 1, Math.floor(t / sec));
      return hz(midis[k]!) * 2 ** ((cents[k] ?? 0) / 1200);
    },
  });

const fixtures: Record<string, Float32Array> = {
  // E-01、M0の疑似マイク確認：無音2秒＋持続音10秒
  'tone-10s.wav': concat(silence(2, FS), tone({ f0: hz(BB3), seconds: 10, peak: 0.4, noiseDb: -50 }, FS)),
  // E-02：振幅を2倍にして±1で切った（飽和した）持続音
  'clip.wav': concat(silence(2, FS), hardClip(tone({ f0: hz(BB3), seconds: 10, peak: 1 }, FS), 2)),
  // E-15、E-16：B♭3より+20セントの持続音
  'sharp20.wav': concat(silence(2, FS), note(10, { f0: hz(BB3) * 2 ** (20 / 1200) })),
  // E-05、E-08など：ロングトーン3回
  'three-takes.wav': threeTakes(),
  // E-06：実音B3（+100セント）
  'three-takes-wrong.wav': threeTakes({ f0: hz(BB3 + 1) }),
  // E-11：音量を±3 dB・5 Hzで揺らす
  'three-takes-tremolo.wav': threeTakes({ levelTremolo: { db: 3, hz: 5 } }),
  // E-17、E-18：高さを±20セント・5 Hzで揺らす
  'three-takes-vibrato.wav': threeTakes({ pitchVibrato: { cents: 20, hz: 5 } }),
  // E-26：メトロノームの音が混ざった持続音
  'tone-with-clicks.wav': withClicks(concat(silence(2, FS), note(20))),
  // E-29：ひと息で3音、その後に1音ずつ3回（3テイクを超える）
  'longtone.wav': concat(silence(4, FS), slur([58, 57, 56], 2), ...[55, 54, 53].flatMap((m) => [silence(1, FS), slur([m], 2)]), silence(2, FS)),
  // E-30：繰り返し流して2回練習する。+10 と −10 セント
  'longtone-short.wav': concat(silence(4, FS), slur([58, 57], 2, [10, -10]), silence(2, FS)),
  // E-31：1音目だけ割れる
  'longtone-clip.wav': concat(silence(4, FS), hardClip(slur([58], 2), 4), silence(1, FS), slur([57], 2), silence(2, FS)),
  // E-19：既知の倍音比の音5秒＋無音3秒（先頭に無音2秒）
  'harmonics-known.wav': concat(silence(2, FS), note(5, { amplitudesDb: KNOWN_HARMONICS_DB }), silence(3, FS)),
};

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries(fixtures)) {
  writeFileSync(path.join(OUT, name), encodeWav16(samples, FS));
  console.log(`${name}  ${(samples.length / FS).toFixed(2)} s`);
}
