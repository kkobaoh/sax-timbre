/**
 * E-21、E-22 用：検証ラボのデータを IndexedDB に直接書く（D10。解析結果は書かず、アプリに計算させる）。
 * 2日 × 条件A・B・対照 × 2録音 × 3テイク。Aと対照は同じ倍音比、Bだけ倍音の傾きを緩く（明るく）する。
 * テイクごとに倍音の傾き・ビブラートの深さ・ノイズに小さな乱れを加える（乱数の種は固定）。
 * ピークは 0.3〜0.4（余裕あり）。1件目の3回目だけ 0.75（ぎりぎり）。
 */
import type { Page } from '@playwright/test';
import { concat, harmonicTone, silence } from '../../src/domain/testing/synth.ts';
import { DEFAULT_SEGMENTATION } from '../../src/domain/model/params.ts';

const FS = 16000;
const F0 = 442 * 2 ** ((58 - 69) / 12); // 実音B♭3
const PRE = 1;
const TAKE = 3.6;
const GAP = 0.8;

export const LAB_STYLES = [
  { id: 'style-a', name: 'いつもの吹き方' },
  { id: 'style-b', name: '口を開けた吹き方' },
  { id: 'style-c', name: 'いつもの吹き方（休憩後）' },
] as const;

const SLOPE: Record<string, number> = { 'style-a': -6, 'style-b': -4.5, 'style-c': -6 };
const DAYS = ['2026-12-01', '2026-12-02'];
/** 1件目の録音（1日目・A）の3回目だけ、上限まで約2.5 dB の「ぎりぎり」にする（検証ラボの印の確認用） */
export const TIGHT_PEAK = 0.75;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

type Seed = { recording: Record<string, unknown>; audio: { id: string; sampleRate: number; pcm16: string } };

function build(): Seed[] {
  const rand = rng(42);
  const out: Seed[] = [];
  let n = 0;
  for (const [di, day] of DAYS.entries()) {
    for (const style of LAB_STYLES) {
      for (let r = 0; r < 2; r++) {
        n++;
        const parts: Float32Array[] = [silence(PRE, FS)];
        const takes: { start: number; end: number }[] = [];
        let pos = PRE * FS;
        for (let t = 0; t < 3; t++) {
          const slope = SLOPE[style.id]! + (rand() - 0.5) * 0.3;
          const tone = harmonicTone({
            f0: F0, fs: FS, seconds: TAKE, peak: n === 1 && t === 2 ? TIGHT_PEAK : 0.3 + rand() * 0.1, fadeSec: 0.05, seed: n * 10 + t,
            amplitudesDb: Array.from({ length: 15 }, (_, h) => slope * h),
            noiseDb: -58 + rand() * 4,
            pitchVibrato: { cents: 3 + rand() * 3, hz: 5 },
          });
          parts.push(tone, silence(GAP, FS));
          takes.push({ start: pos, end: pos + tone.length });
          pos += tone.length + GAP * FS;
        }
        const samples = concat(...parts);
        const pcm = new Int16Array(samples.length);
        for (let i = 0; i < samples.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 0x7fff);
        const id = `lab-${n}`;
        out.push({
          recording: {
            id, createdAt: `${day}T${String(10 + di).padStart(2, '0')}:${String(r * 10 + LAB_STYLES.indexOf(style)).padStart(2, '0')}:00.000Z`,
            note: 'G4', settingId: null, playingStyleId: style.id, performer: 'self', source: 'mic', sameCondition: true,
            sampleRate: FS, durationSamples: samples.length, audioId: `${id}-audio`, takes,
            segmentationParams: DEFAULT_SEGMENTATION, preRollFrameDb: Array(100).fill(-90), referencePitchHz: 442, mic: null,
            clipped: { any: false, takes: [] }, dropouts: 0, memo: '', appVersion: 'seed',
          },
          audio: { id: `${id}-audio`, sampleRate: FS, pcm16: Buffer.from(pcm.buffer).toString('base64') },
        });
      }
    }
  }
  return out;
}

/** アプリを一度開いて DB を作らせてから書き、再読み込みする */
export async function seedLab(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'マイクをオンにする' }).waitFor();
  const seeds = build();
  const styles = LAB_STYLES.map((s) => ({ ...s, memo: '', createdAt: '2026-11-30T00:00:00.000Z' }));
  await page.evaluate(async ({ seeds, styles }) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('sax-timbre');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const tx = db.transaction(['recordings', 'audio', 'playingStyles'], 'readwrite');
    for (const s of styles) tx.objectStore('playingStyles').put(s);
    for (const s of seeds) {
      const bin = atob(s.audio.pcm16);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      tx.objectStore('recordings').put(s.recording);
      tx.objectStore('audio').put({ ...s.audio, pcm16: bytes.buffer });
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, { seeds, styles });
  await page.reload();
}
