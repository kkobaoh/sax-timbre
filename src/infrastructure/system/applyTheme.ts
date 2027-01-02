import type { Theme } from '../../domain/model/preferences.ts';

declare global {
  interface Window {
    /** public/theme.js が用意する */
    applyTheme?: (theme: Theme) => void;
  }
}

/** 選んだテーマの色にし、次に開いたときの最初の描画のために覚えておく */
export function applyTheme(theme: Theme): void {
  window.applyTheme?.(theme);
}
