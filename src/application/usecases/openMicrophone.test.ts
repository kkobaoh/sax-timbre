import { describe, expect, it } from 'vitest';
import { toMicSettings } from '../../domain/model/mic.ts';
import { MicPermissionDenied, type Microphone } from '../ports/Microphone.ts';
import { FakeCaptureStream } from '../testing/fakes.ts';
import { openMicrophone } from './openMicrophone.ts';

const mic = (open: Microphone['open']): Microphone => ({ open, close: async () => {} });

describe('openMicrophone', () => {
  it('開けたらストリームと設定を返す', async () => {
    const stream = new FakeCaptureStream();
    const settings = toMicSettings({ autoGainControl: false });
    const r = await openMicrophone(mic(async () => ({ stream, settings })));
    expect(r).toEqual({ kind: 'opened', mic: { stream, settings } });
  });

  it('拒否されたら denied', async () => {
    const r = await openMicrophone(mic(async () => { throw new MicPermissionDenied(); }));
    expect(r).toEqual({ kind: 'denied' });
  });

  it('それ以外のエラーは failed と理由', async () => {
    const r = await openMicrophone(mic(async () => { throw new Error('マイクが見つかりません'); }));
    expect(r).toEqual({ kind: 'failed', message: 'マイクが見つかりません' });
  });
});
