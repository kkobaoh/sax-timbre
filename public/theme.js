// テーマ（03 §3.1.1）。最初の描画の前に動かすため、head で読み込み、アプリの JS とは分けている。
// 設定の元は IndexedDB。読み込みを待つ間に別の色が見えないよう、同じ値を localStorage にも写しておく。
(() => {
  const KEY = 'sax-timbre-theme';
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'system';
  const paint = () => {
    const theme = choice === 'light' || choice === 'dark' ? choice : system.matches ? 'dark' : 'light';
    root.dataset.theme = theme;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.media = m.dataset.theme === theme ? 'all' : 'not all';
  };
  system.addEventListener('change', paint);
  window.applyTheme = (next) => {
    choice = next;
    paint();
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // 保存できなければ、次に開いたとき一瞬だけ端末の色になる
    }
  };
  try {
    choice = localStorage.getItem(KEY) ?? 'system';
  } catch {
    // 読めないときは端末に合わせる
  }
  paint();
})();
