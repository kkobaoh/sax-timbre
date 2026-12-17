import styles from './Screen.module.css';

export function RecordScreen() {
  return (
    <>
      <header className={styles.header}>
        <h1>録音</h1>
      </header>
      <main className={styles.main}>
        <p className={styles.placeholder}>録音機能はM1で追加します。</p>
      </main>
    </>
  );
}
