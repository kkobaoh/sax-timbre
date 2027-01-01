/** 画面が消えないようにする。対応していない・断られたときも、何も起こさない */
export interface ScreenWakeLock {
  acquire(): void;
  release(): void;
}
