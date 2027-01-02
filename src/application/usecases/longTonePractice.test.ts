import { describe, expect, it } from 'vitest';
import { analyzeBreath, type BreathContext } from '../../domain/longtone/analyzeBreath.ts';
import { slurredTone } from '../../domain/testing/synth.ts';
import type { LongToneAnalyzer } from '../ports/LongToneAnalyzer.ts';
import { InMemoryLongToneRepository, RecordingExporter, SequentialIds } from '../testing/fakes.ts';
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
  const p = LongTonePractice.begin({ analyzer, repo, ids }, {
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
    const p = LongTonePractice.begin({
      repo, ids: new SequentialIds(),
      analyzer: { async analyze(x, fs, ctx, reuse) { if (n++ === 0) throw new Error('x'); return analyzeBreath(x, fs, ctx, reuse); } },
    }, { startedAt: new Date(0), startMidi: 58, bpm: 60, referencePitchHz: 442, sampleRate: FS, mic: {} as never, appVersion: '' });
    p.addBreath(breath(tone([58])));
    p.addBreath(breath(tone([57])));
    await p.settled();
    expect(p.failedBreaths).toBe(1);
    expect(targets(p)).toEqual([[57]]);
  });

  it('1回分を、0.5秒の無音をはさんで1つのWAVにする', async () => {
    const { p } = setup(undefined, new Date(2027, 0, 2, 9, 5, 3).toISOString());
    p.addBreath(breath(tone([58])));
    p.addBreath(breath(tone([57])));
    await p.settled();
    const exporter = new RecordingExporter();
    expect(await p.exportWav(exporter)).toBe('longtone_G4_20270102-090503.wav');
    expect(exporter.pcmCalls[0]!.sampleRate).toBe(FS);
    expect(exporter.pcmCalls[0]!.parts.map((x) => x.byteLength / 2 / FS)).toEqual([2, 0.5, 2]);
  });

  it('ファイル名の♯と♭は英字にする', async () => {
    const { p } = setup();
    p.addBreath(breath(tone([58])));
    await p.changeStart(57);
    expect(await p.exportWav(new RecordingExporter())).toMatch(/^longtone_Fs4_/);
    await p.changeStart(54);
    expect(await p.exportWav(new RecordingExporter())).toMatch(/^longtone_Eb4_/);
  });

  it('保存した回を開き直す。高さの列は要るときに計算し、数値は変えない', async () => {
    const { p, repo } = setup();
    p.addBreath(breath(tone([58, 57])));
    p.addBreath(breath(tone([56, 55])));
    await p.settled();
    await p.merge(0, 1);
    const saved = repo.sessions.get(p.session.id)!;
    let analyzed = 0;
    const analyzer: LongToneAnalyzer = { async analyze(...a) { analyzed++; return analyzeBreath(...a); } };
    const again = LongTonePractice.reopen({ analyzer, repo, ids: new SequentialIds() }, saved);
    expect(again.session).toBe(saved);
    expect(again.pitchOf(1)).toBeNull();
    await again.preparePitch(1);
    await again.preparePitch(1);
    expect(analyzed).toBe(1);
    // 保存した音は16bitに丸めてあるので、録った直後の計算とは0.1セント未満ずれる
    const before = p.pitchOf(1)!, after = again.pitchOf(1)!;
    expect([after.hop, after.first, after.midi.length]).toEqual([before.hop, before.first, before.midi.length]);
    expect(after.midi.map((m) => m === null)).toEqual(before.midi.map((m) => m === null));
    expect(Math.max(...after.midi.map((m, i) => 100 * Math.abs((m ?? 0) - (before.midi[i] ?? 0))))).toBeLessThan(0.1);
    expect(again.session).toBe(saved);
    // 高さの列がないままでも直せる
    expect(await again.split(0, 0, 2 * FS)).toBe(true);
    expect(again.session.breaths[0]!.notes.map((n) => n.targetMidi)).toEqual([58, 57]);
    await again.changeStart(70);
    expect(repo.sessions.get(saved.id)!.breaths.map((b) => b.notes.map((n) => n.targetMidi))).toEqual([[70, 69], [68, 67]]);
    await again.remove();
    expect(repo.sessions.size + repo.audio.size).toBe(0);
  });

  it('消すと、音声も消える', async () => {
    const { p, repo } = setup();
    p.addBreath(breath(tone([58])));
    await p.settled();
    await p.remove();
    expect(repo.sessions.size + repo.audio.size).toBe(0);
  });
});
