import type { MicUnavailableReason } from '../../application/ports/Microphone.ts';

const OPEN_IN_CHROME = 'Android版のChromeで開いてください。';

/** マイクが使えない理由と、次にすること（03 §3.6） */
const PROBLEMS: Record<MicUnavailableReason, { cause: string; action: string }> = {
  'no-device': { cause: 'マイクが見つかりません。', action: 'マイクをつないでから、もう一度試してください。' },
  'in-use': { cause: 'マイクの音を受け取れません。ほかのアプリがマイクを使っているかもしれません。', action: '通話や録音など、マイクを使うアプリを閉じてから、もう一度試してください。' },
  'in-app-browser': { cause: 'アプリの中のブラウザで開いているため、マイクを使えません。', action: '画面のメニューから「ブラウザで開く」などを選び、Chromeで開いてください。見つからないときは、このページのアドレスをコピーしてChromeで開いてください。' },
  unsupported: { cause: 'このブラウザでは、マイクを使えません。', action: OPEN_IN_CHROME },
  unknown: { cause: 'マイクの準備がうまくいきませんでした。', action: 'ほかのアプリやタブを閉じてから、もう一度試してください。' },
};

export function micProblem(reason: MicUnavailableReason): { cause: string; action: string } {
  return PROBLEMS[reason];
}
