import { Sheet } from './SelectionSheets.tsx';
import { StorageNote } from './StorageNote.tsx';
import styles from './Panel.module.css';

/** 使い方の中身（03 §3.6）。初回の案内と、後から開くシートで同じものを出す */
function GuideBody() {
  return (
    <div className={styles.guide}>
      <p>アルトサックスのロングトーンを録音して、倍音や高さの安定を見る練習用アプリです。Android版のChrome向けです。iPhoneでは動作を確かめていません。</p>
      <h3 className={styles.title}>音割れせずに録るには</h3>
      <ul className={styles.steps}>
        <li>スマホをベルの正面からずらし、少し離して置く</li>
        <li>録音の前に、いちばん大きく吹く音を試し吹きする。「余裕あり」と出ない間は、置き場所を変える</li>
        <li>録音を見比べるときは、毎回同じ場所に置く。場所が変わると、値も変わることがあります</li>
      </ul>
      <h3 className={styles.title}>録音の保存先</h3>
      <p>録音はこの端末の中だけに保存し、外部には送りません。</p>
      <StorageNote />
    </div>
  );
}

/** 初めて開いたときに、録音画面の上に出す案内。画面はふさがない */
export function FirstGuide({ onClose }: { onClose: () => void }) {
  return (
    <section className={styles.panel} aria-labelledby="first-guide-title">
      <h2 id="first-guide-title" className={styles.sheetTitle}>はじめての方へ</h2>
      <GuideBody />
      <button type="button" className={styles.secondary} onClick={onClose}>案内を閉じる</button>
      <p className={styles.note}>右上の「使い方」から、いつでも読めます。</p>
    </section>
  );
}

export function GuideSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="使い方" onClose={onClose}>
      <GuideBody />
    </Sheet>
  );
}
