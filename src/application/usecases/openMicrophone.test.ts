import { describe, expect, it } from 'vitest';
import { toMicSettings } from '../../domain/model/mic.ts';
import { MicPermissionDenied, MicUnavailable, type Microphone } from '../ports/Microphone.ts';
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

  it('使えない理由が分かれば failed と理由', async () => {
    const r = await openMicrophone(mic(async () => { throw new MicUnavailable('no-device'); }));
    expect(r).toEqual({ kind: 'failed', reason: 'no-device' });
  });

  it('分からないエラーは unknown とし、例外の文は渡さない', async () => {
    const r = await openMicrophone(mic(async () => { throw new Error('Requested device not found'); }));
    expect(r).toEqual({ kind: 'failed', reason: 'unknown' });
  });
});
