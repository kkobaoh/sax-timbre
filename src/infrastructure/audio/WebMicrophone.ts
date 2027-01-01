import type { FrameChunk } from '../../domain/audio/captureBuffer.ts';
import { REQUESTED_MIC, toMicSettings } from '../../domain/model/mic.ts';
import {
  type CaptureStream,
  type Microphone,
  type OpenedMicrophone,
} from '../../application/ports/Microphone.ts';
import { toMicError } from './micErrors.ts';
import workletUrl from './capture.worklet.ts?worker&url';

/** getUserMedia と AudioWorklet によるマイク（04-audio-pipeline.md §4.0〜4.2） */
export class WebMicrophone implements Microphone {
  private media: MediaStream | null = null;
  private context: AudioContext | null = null;

  async open(): Promise<OpenedMicrophone> {
    await this.close();
    // アプリ内ブラウザなどでは mediaDevices がない（型の上では必ずあることになっている）
    if (!(navigator.mediaDevices as MediaDevices | undefined)) throw toMicError(null, navigator.userAgent);
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: { ...REQUESTED_MIC, channelCount: 1 } });
    } catch (e) {
      throw toMicError(e, navigator.userAgent);
    }
    const track = media.getAudioTracks()[0];
    if (!track) throw new Error('マイクの音声が見つかりません');

    // サンプルレートは指定せず端末の値を使う
    const context = new AudioContext();
    try {
      await context.audioWorklet.addModule(workletUrl);
      await context.resume();
      const source = context.createMediaStreamSource(media);
      const node = new AudioWorkletNode(context, 'capture', { numberOfInputs: 1, numberOfOutputs: 1 });
      // 出力を無音で destination につなぎ、確実に処理されるようにする
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(node).connect(mute).connect(context.destination);

      const s = track.getSettings();
      const settings = toMicSettings({
        echoCancellation: asOnOff(s.echoCancellation),
        noiseSuppression: s.noiseSuppression,
        autoGainControl: s.autoGainControl,
        sampleRate: s.sampleRate,
        channelCount: s.channelCount,
        deviceLabel: track.label || undefined,
      });
      this.media = media;
      this.context = context;
      return { stream: new WorkletCaptureStream(context, node), settings };
    } catch (e) {
      media.getTracks().forEach((t) => t.stop());
      await context.close();
      throw e;
    }
  }

  async close(): Promise<void> {
    this.media?.getTracks().forEach((t) => t.stop());
    this.media = null;
    const ctx = this.context;
    this.context = null;
    if (ctx && ctx.state !== 'closed') await ctx.close();
  }
}

/** エコー除去は 'all'・'remote-only' のような文字列で返ることがある。文字列はオンとみなす */
function asOnOff(v: boolean | string | undefined): boolean | undefined {
  return typeof v === 'string' ? true : v;
}

class WorkletCaptureStream implements CaptureStream {
  private readonly listeners = new Set<(c: FrameChunk) => void>();

  constructor(
    private readonly context: AudioContext,
    private readonly node: AudioWorkletNode,
  ) {
    node.port.onmessage = (e: MessageEvent<FrameChunk>) => {
      for (const cb of this.listeners) cb(e.data);
    };
  }

  get sampleRate(): number {
    return this.context.sampleRate;
  }

  onChunk(cb: (c: FrameChunk) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  currentFrame(): number {
    return Math.round(this.context.currentTime * this.context.sampleRate);
  }

  flush(): void {
    this.node.port.postMessage('flush');
  }
}
