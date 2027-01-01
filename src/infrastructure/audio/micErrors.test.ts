import { describe, expect, it } from 'vitest';
import { MicPermissionDenied, MicUnavailable } from '../../application/ports/Microphone.ts';
import { isInAppBrowser, toMicError } from './micErrors.ts';

const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';
const LINE_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.0.0';
const err = (name: string) => new DOMException('Requested device not found', name);
const reason = (e: Error) => (e instanceof MicUnavailable ? e.reason : e.constructor.name);

describe('マイクのエラーの分類', () => {
  it.each([
    ['NotFoundError', 'no-device'],
    ['NotReadableError', 'in-use'],
    ['AbortError', 'unknown'],
  ])('%s は %s', (name, expected) => {
    expect(reason(toMicError(err(name), CHROME))).toBe(expected);
  });

  it('拒否は、ふつうのブラウザなら許可の案内、アプリ内ブラウザなら Chrome への案内', () => {
    expect(toMicError(err('NotAllowedError'), CHROME)).toBeInstanceOf(MicPermissionDenied);
    expect(toMicError(err('SecurityError'), CHROME)).toBeInstanceOf(MicPermissionDenied);
    expect(reason(toMicError(err('NotAllowedError'), WEBVIEW))).toBe('in-app-browser');
  });

  it('mediaDevices がないときは、アプリ内ブラウザかどうかで分ける', () => {
    expect(reason(toMicError(null, CHROME))).toBe('unsupported');
    expect(reason(toMicError(null, LINE_IOS))).toBe('in-app-browser');
  });

  it('アプリ内でも、マイクがない・使用中は、その理由を出す', () => {
    expect(reason(toMicError(err('NotFoundError'), WEBVIEW))).toBe('no-device');
  });

  it('アプリ内ブラウザの見分け', () => {
    expect(isInAppBrowser(CHROME)).toBe(false);
    expect(isInAppBrowser(WEBVIEW)).toBe(true);
    expect(isInAppBrowser(`${CHROME} Instagram 300.0`)).toBe(true);
    expect(isInAppBrowser(`${CHROME} [FBAN/FB4A;FBAV/500]`)).toBe(true);
  });
});
