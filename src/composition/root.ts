/**
 * composition root：各層の組み立てはここだけで行う。
 * M0ではまだポートの実装がないため空。M1でマイクなどをここでつなぐ。
 */
import type { AppDependencies } from '../presentation/App.tsx';

export function composeApp(): AppDependencies {
  return {};
}
