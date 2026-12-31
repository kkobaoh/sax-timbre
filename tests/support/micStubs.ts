import type { Page } from '@playwright/test';

/**
 * マイクの拒否を再現する（E-03）。アプリにテスト用の分岐を入れず、ブラウザAPIを差し替える。
 * window.__micDenied を false にすると、次の要求からは本物（疑似マイク）を使う。
 */
export async function denyMicrophone(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __micDenied: boolean };
    w.__micDenied = true;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (constraints) =>
      w.__micDenied
        ? Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
        : original(constraints);
  });
}

export async function allowMicrophoneAgain(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __micDenied: boolean }).__micDenied = false;
  });
}

/** マイクを開くと、指定した名前の例外になる（E-28）。window.__micError を null にすると本物に戻る */
export async function failMicrophone(page: Page, name: string, message: string): Promise<void> {
  await page.addInitScript(([name, message]) => {
    const w = window as unknown as { __micError: string | null };
    w.__micError = name!;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (constraints) =>
      w.__micError ? Promise.reject(new DOMException(message, w.__micError)) : original(constraints);
  }, [name, message]);
}

export async function fixMicrophone(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __micError: string | null }).__micError = null;
  });
}

/** mediaDevices がないブラウザを再現する（E-28） */
export async function removeMediaDevices(page: Page): Promise<void> {
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }));
}

/**
 * 自動補正がオフにならない端末を再現する（E-04）。getSettings の値だけを差し替える。
 */
export async function overrideMicSettings(
  page: Page,
  values: { echoCancellation?: boolean; noiseSuppression?: boolean; autoGainControl?: boolean },
): Promise<void> {
  await page.addInitScript((v) => {
    const original = MediaStreamTrack.prototype.getSettings;
    MediaStreamTrack.prototype.getSettings = function getSettings() {
      return { ...original.call(this), ...v };
    };
  }, values);
}
