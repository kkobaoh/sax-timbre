/** 待ち時間の上限に使う（ブラウザの setTimeout を application から直接使わないため） */
export interface Timer {
  delay(ms: number): Promise<void>;
}
