import type { ScreenWakeLock } from '../../application/ports/ScreenWakeLock.ts';

/** Screen Wake Lock API。画面を離れると自動で外れるので、戻ったら取り直す */
export class WebScreenWakeLock implements ScreenWakeLock {
  private wanted = false;
  private sentinel: WakeLockSentinel | null = null;

  acquire(): void {
    if (this.wanted) return;
    this.wanted = true;
    document.addEventListener('visibilitychange', this.onVisible);
    void this.request();
  }

  release(): void {
    this.wanted = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    const s = this.sentinel;
    this.sentinel = null;
    void s?.release().catch(() => {});
  }

  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') void this.request();
  };

  private async request(): Promise<void> {
    // 型の上では必ずあるが、対応していないブラウザではない
    const api = (navigator as { wakeLock?: WakeLock }).wakeLock;
    if (!api) return;
    try {
      const s = await api.request('screen');
      if (this.wanted) this.sentinel = s;
      else await s.release();
    } catch {
      // 電池の節約中などは断られる。練習はそのまま続けられる
    }
  }
}
