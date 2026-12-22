import { MetronomePanel } from '../components/MetronomePanel.tsx';
import type { MetronomeState } from '../hooks/useMetronome.ts';
import styles from './Screen.module.css';

/** メトロノーム画面（14-metronome.md）。マイクは使わない */
export function MetronomeScreen({ m }: { m: MetronomeState }) {
  return (
    <>
      <header className={styles.header}><h1>メトロノーム</h1></header>
      <main className={styles.main}><MetronomePanel m={m} /></main>
    </>
  );
}
