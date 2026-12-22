import { describe, expect, it } from 'vitest';
import { BeatClock, clampTempo, normalizeMetronome, TapTempo } from './metronome.ts';

describe('メトロノーム（14-metronome.md）', () => {
  it('拍は 60 / テンポ ごとに並び、拍子どおりに強拍が入る', () => {
    const c = new BeatClock(10, 120, 3);
    const beats = c.beatsUntil(12.01);
    expect(beats.map((b) => b.time)).toEqual([10, 10.5, 11, 11.5, 12]);
    expect(beats.map((b) => b.beatInBar)).toEqual([0, 1, 2, 0, 1]);
    expect(beats.map((b) => b.accent)).toEqual([true, false, false, true, false]);
    // 同じ拍を二度返さない
    expect(c.beatsUntil(12.01)).toEqual([]);
    expect(c.beatsUntil(12.6).map((b) => b.index)).toEqual([5]);
  });

  it('拍子「なし」はすべて弱拍', () => {
    const beats = new BeatClock(0, 60, 1).beatsUntil(3.5);
    expect(beats.every((b) => !b.accent && b.beatInBar === 0)).toBe(true);
    expect(beats).toHaveLength(4);
  });

  it('テンポを変えると、次の拍から新しい間隔になり、それまでの拍は動かない', () => {
    const c = new BeatClock(0, 60, 4);
    expect(c.beatsUntil(2.5).map((b) => b.time)).toEqual([0, 1, 2]);
    c.setTempo(120);
    expect(c.beatsUntil(4).map((b) => b.time)).toEqual([2.5, 3, 3.5]);
    // 拍の番号と小節の位置は続いている
    const more = c.beatsUntil(4.1);
    expect(more.map((b) => [b.index, b.beatInBar])).toEqual([[6, 2]]);
  });

  it('鳴らす前にテンポを変えたら、始めの時刻はそのまま', () => {
    const c = new BeatClock(5, 60, 4);
    c.setTempo(240);
    expect(c.beatsUntil(5.6).map((b) => b.time)).toEqual([5, 5.25, 5.5]);
  });

  it('拍子を変えると、次の拍が小節の頭になる', () => {
    const c = new BeatClock(0, 60, 4);
    c.beatsUntil(1.5); // 0, 1
    c.setBeatsPerBar(3);
    const beats = c.beatsUntil(5.5);
    expect(beats.map((b) => b.beatInBar)).toEqual([0, 1, 2, 0]);
    expect(beats[0]!.accent).toBe(true);
    expect(beats.map((b) => b.time)).toEqual([2, 3, 4, 5]);
  });

  it('長く鳴らしても誤差がたまらない（1万拍目の時刻が計算どおり）', () => {
    // 25 ms ごとの予約と同じように、少しずつ先の拍を取り出す
    const c = new BeatClock(0, 97, 4);
    let found: number | null = null;
    for (let until = 0.12; found === null; until += 0.025) {
      found = c.beatsUntil(until).find((b) => b.index === 10000)?.time ?? null;
    }
    expect(found).toBeCloseTo((10000 * 60) / 97, 9);
  });

  it('タップ：等間隔で押すとそのテンポ。2秒空いたら数え直す', () => {
    const t = new TapTempo();
    expect(t.tap(0)).toBeNull();
    expect(t.tap(0.5)).toBe(120);
    expect(t.tap(1)).toBe(120);
    expect(t.tap(1.5)).toBe(120);
    expect(t.tap(5)).toBeNull(); // 3.5秒空いた
    expect(t.tap(6)).toBe(60);
  });

  it('タップ：直近の5回分だけで決める', () => {
    const t = new TapTempo();
    [0, 1, 2, 3].forEach((x) => t.tap(x)); // 60
    let bpm: number | null = null;
    for (let i = 1; i <= 4; i++) bpm = t.tap(3 + i * 0.5); // 120 で4回
    expect(bpm).toBe(120);
  });

  it('テンポは 30〜240 の整数、保存されていた値もそろえる', () => {
    expect(clampTempo(10)).toBe(30);
    expect(clampTempo(300)).toBe(240);
    expect(clampTempo(72.6)).toBe(73);
    expect(new TapTempo().tap(0)).toBeNull();
    expect(normalizeMetronome(undefined)).toEqual({ bpm: 60, beatsPerBar: 4, volume: 0.6, soundWhileRecording: false });
    expect(normalizeMetronome({ bpm: 999, beatsPerBar: 9, volume: 3 })).toEqual({ bpm: 240, beatsPerBar: 4, volume: 1, soundWhileRecording: false });
  });
});
