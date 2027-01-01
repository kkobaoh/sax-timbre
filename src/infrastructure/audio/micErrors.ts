import { MicPermissionDenied, MicUnavailable } from '../../application/ports/Microphone.ts';

/** ほかのアプリの中で開かれたブラウザか（Android の WebView、LINE、Instagram、Facebook） */
export function isInAppBrowser(userAgent: string): boolean {
  return /; wv\)|\bLine\/|Instagram|FBAN|FBAV/.test(userAgent);
}

/**
 * マイクを開けなかった理由を分ける（03 §3.6）。
 * error が null なのは、ブラウザに mediaDevices がないとき
 */
export function toMicError(error: unknown, userAgent: string): MicPermissionDenied | MicUnavailable {
  if (error === null) return new MicUnavailable(isInAppBrowser(userAgent) ? 'in-app-browser' : 'unsupported');
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    // アプリ内ブラウザは許可を求めずに拒否することがあり、許可の手順を案内しても直せない
    return isInAppBrowser(userAgent) ? new MicUnavailable('in-app-browser') : new MicPermissionDenied();
  }
  if (name === 'NotFoundError') return new MicUnavailable('no-device');
  if (name === 'NotReadableError') return new MicUnavailable('in-use');
  return new MicUnavailable('unknown');
}
