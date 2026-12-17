import styles from './Screen.module.css';

export function HistoryScreen() {
  return (
    <>
      <header className={styles.header}>
        <h1>履歴</h1>
      </header>
      <main className={styles.main}>
        <p className={styles.placeholder}>保存した録音はまだありません。</p>
      </main>
    </>
  );
}
