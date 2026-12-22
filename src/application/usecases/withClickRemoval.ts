import { ClickRemover } from '../../domain/metronome/click.ts';
import type { CaptureStream } from '../ports/Microphone.ts';

/** 音を止めてからも除去を続ける秒数（Bluetooth などの遅れと部屋の響きの分） */
export const CLICK_HOLD_SECONDS = 1;

/**
 * マイクの音声から、鳴っているメトロノームの音を取り除いて配る（14-metronome.md §14.6）。
 * チューナー・音量・区切り・録音のすべてが、除去した後の音声を使う
 */
export function withClickRemoval(stream: CaptureStream, isAudible: () => boolean): CaptureStream {
  const remover = new ClickRemover(stream.sampleRate);
  const listeners = new Set<Parameters<CaptureStream['onChunk']>[0]>();
  let removeUntil = -Infinity;
  stream.onChunk((c) => {
    if (isAudible()) removeUntil = c.frame + c.samples.length + CLICK_HOLD_SECONDS * stream.sampleRate;
    const chunk = { ...c, samples: remover.process(c.samples, c.frame < removeUntil) };
    for (const cb of listeners) cb(chunk);
  });
  return {
    sampleRate: stream.sampleRate,
    onChunk(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    currentFrame: () => stream.currentFrame(),
    flush: () => stream.flush(),
  };
}
