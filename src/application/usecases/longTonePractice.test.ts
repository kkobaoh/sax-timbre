import { describe, expect, it } from 'vitest';
import { analyzeBreath, type BreathContext } from '../../domain/longtone/analyzeBreath.ts';
import { slurredTone } from '../../domain/testing/synth.ts';
import type { LongToneAnalyzer } from '../ports/LongToneAnalyzer.ts';
import { InMemoryLongToneRepository, SequentialIds } from '../testing/fakes.ts';
import { LongTonePractice } from './longTonePractice.ts';

const FS = 16000;
const tone = (notes: number[], sec = 2, cents = 0) =>
  slurredTone({ fs: FS, seconds: notes.length * sec, noiseDb: -60, hzAt: (t) => 442 * 2 ** ((notes[Math.min(notes.length - 1, Math.floor(t / sec))]! - 69 + cents / 100) / 12) });
const breath = (samples: Float32Array) => ({ samples });

function setup(repo = new InMemoryLongToneRepository(), startedAt = '2027-01-01T00:00:00.000Z', ids = new SequentialIds()) {
  const contexts: BreathContext[] = [];
  const analyzer: LongToneAnalyzer = {
    async analyze(samples, fs, ctx, reuse) {
      contexts.push(ctx);
      return analyzeBreath(samples, fs, ctx, reuse);
    },
  };
  const p = new LongTonePractice({ analyzer, repo, ids }, {
    startedAt: new Date(startedAt), startMidi: 58, bpm: 60, referencePitchHz: 442, sampleRate: FS, mic: {} as never, appVersion: 'test',
  });
  return { p, repo, contexts };
}
const targets = (p: LongTonePractice) => p.session.breaths.map((b) => b.notes.map((n) => n.targetMidi));

describe('ロングトーンの1回分', () => {
  it('ひと息ごとに解析して保存する。次のひと息には前の音を渡す', async () => {
    const { p, repo, contexts } = setup();
    p.addBreath(breath(tone([58, 57])));
    await p.settled();
    expect(repo.sessions.get(p.session.id)!.breaths).toHaveLength(1);
    p.addBreath(breath(tone([56])));
    await p.settled();
    expect(targets(p)).toEqual([[58, 57], [56]]);
    expect(contexts.map((c) => c.previous)).toEqual([null, 57]);
    const saved = repo.sessions.get(p.session.id)!;
    expect(saved.breaths.map((b) => repo.audio.get(b.audioId)!.pcm16.byteLength)).toEqual([4 * FS * 2, 2 * FS * 2]);
  });

  it('高さの取れないひと息は捨てる。何もなければ保存しない', async () => {
    const { p, repo } = setup();
    p.addBreath(breath(slurredTone({ fs: FS, seconds: 2, hzAt: () => null, noiseDb: -20 })));
    await p.settled();
    expect(p.session.breaths).toEqual([]);
    expect(repo.sessions.size).toBe(0);
  });

  it('保存できなかった分は、次のひと息で保存し直す', async () => {
    const { p, repo } = setup();
    repo.full = true;
    p.addBreath(breath(tone([58])));
    await p.settled();
    expect(p.saveFailed).toBe(true);
    expect((await p.audioOf(p.session.breaths[0]!.audioId))!.samples.length).toBe(2 * FS);
    repo.full = false;
    p.addBreath(breath(tone([57])));
    await p.settled();
    expect(p.saveFailed).toBe(false);
    expect(repo.audio.size).toBe(2);
  });

  it('前回と並べる。聴き比べの音声も取れる', async () => {
    const ids = new SequentialIds();
    const first = setup(undefined, '2027-01-01T00:00:00.000Z', ids);
    first.p.addBreath(breath(tone([58, 57], 2, 10)));
    await first.p.settled();
    expect((await first.p.loadPrevious()).size).toBe(0);
    const second = setup(first.repo, '2027-01-02T00:00:00.000Z', ids);
    second.p.addBreath(breath(tone([58], 2, -5)));
    await second.p.settled();
    const prev = (await second.p.loadPrevious()).get(58)!;
    expect(Math.abs(prev.note.offsetCents! - 10)).toBeLessThan(1);
    expect((await second.p.audioOf(prev.audioId))!.samples.length).toBe(4 * FS);
  });

  it('つなげる・分けるで計算し直し、保存する', async () => {
    const { p, repo } = setup();
    p.addBreath(breath(tone([58, 57, 56])));
    await p.settled();
    expect(await p.merge(0, 1)).toBe(true);
    expect(p.session.breaths[0]!.notes).toHaveLength(2);
    expect(p.session.breaths[0]!.edited).toBe(true);
    expect(await p.split(0, 1, 5 * FS)).toBe(true);
    expect(p.session.breaths[0]!.notes.map((n) => n.start).at(-1)).toBe(5 * FS);
    expect(repo.sessions.get(p.session.id)!.breaths[0]!.notes).toHaveLength(3);
    expect(await p.merge(0, 0)).toBe(false);
    expect(await p.split(0, 0, 10)).toBe(false);
  });

  it('始めの音を変えると分け直す。手で直したひと息は分け目を残す', async () => {
    const { p } = setup();
    p.addBreath(breath(tone([58, 57])));
    p.addBreath(breath(tone([56, 55])));
    await p.settled();
    await p.merge(0, 1);
    await p.changeStart(70);
    expect(p.session.startMidi).toBe(70);
    expect(p.session.breaths[0]!.notes).toHaveLength(1);
    expect([69, 70]).toContain(p.session.breaths[0]!.notes[0]!.targetMidi);
    expect(p.session.breaths[1]!.notes).toHaveLength(2);
  });

  it('1つの解析に失敗しても、ほかのひと息は残る', async () => {
    const repo = new InMemoryLongToneRepository();
    let n = 0;
    const p = new LongTonePractice({
      repo, ids: new SequentialIds(),
      analyzer: { async analyze(x, fs, ctx, reuse) { if (n++ === 0) throw new Error('x'); return analyzeBreath(x, fs, ctx, reuse); } },
    }, { startedAt: new Date(0), startMidi: 58, bpm: 60, referencePitchHz: 442, sampleRate: FS, mic: {} as never, appVersion: '' });
    p.addBreath(breath(tone([58])));
    p.addBreath(breath(tone([57])));
    await p.settled();
    expect(p.failedBreaths).toBe(1);
    expect(targets(p)).toEqual([[57]]);
  });

  it('消すと、音声も消える', async () => {
    const { p, repo } = setup();
    p.addBreath(breath(tone([58])));
    await p.settled();
    await p.remove();
    expect(repo.sessions.size + repo.audio.size).toBe(0);
  });
});
