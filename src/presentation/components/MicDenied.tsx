import styles from './Panel.module.css';

/** マイクを拒否されたとき（E-03、モックアップ「マイク拒否」） */
export function MicDenied({ onRetry, onOpenAnalysis }: { onRetry: () => void; onOpenAnalysis: () => void }) {
  return (
    <>
      <section className={`${styles.panel} ${styles.deniedPanel}`} aria-labelledby="denied-title">
        <h2 id="denied-title" className={styles.deniedTitle}>マイクが使えません</h2>
        <p className={styles.sub}>このサイトのマイクがブロックされています</p>
        <p>録音とチューナーにはマイクが必要です。Chromeの設定で許可してから、もう一度試してください。</p>
        <ol className={styles.steps}>
          <li>アドレスバーの左にあるアイコンをタップ</li>
          <li>「権限」→「マイク」を開く</li>
          <li>「許可」を選ぶ</li>
          <li>この画面に戻り、下のボタンを押す</li>
        </ol>
        <button type="button" className={styles.primary} onClick={onRetry}>もう一度試す</button>
        <p className={styles.note}>
          許可の画面が出ない場合は、Chromeの「設定」→「サイトの設定」→「マイク」で、このサイトがブロックされていないか確かめてください。
        </p>
        <div className={styles.historyLink}>
          <span>保存済みの録音は、マイクなしで見られます</span>
          <button type="button" className={styles.secondary} onClick={onOpenAnalysis}>分析を開く</button>
        </div>
      </section>
    </>
  );
}
