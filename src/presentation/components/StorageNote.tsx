import styles from './Panel.module.css';

/** 録音が消える場合があることの注意書き（03 §3.6、F-37） */
export function StorageNote() {
  return (
    <p className={styles.note}>
      ブラウザのデータを消すと、録音も消えます。残したい録音は、結果の画面の「WAVを書き出す」で1件ずつ保存できます。
    </p>
  );
}
