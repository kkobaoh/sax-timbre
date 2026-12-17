/** 中断の合図。ブラウザの AbortSignal をそのまま渡せる最小の形（application 層は DOM 型に依存しない） */
export interface CancelSignal {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
}
