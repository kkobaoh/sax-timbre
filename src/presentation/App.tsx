import { useState } from 'react';
import { HistoryScreen } from './screens/HistoryScreen.tsx';
import { RecordScreen } from './screens/RecordScreen.tsx';
import styles from './App.module.css';

/** 画面が使うユースケース。composition root が組み立てて渡す（M1から増える） */
export type AppDependencies = Record<string, never>;

type Tab = 'record' | 'history';

export function App(_props: { deps: AppDependencies }) {
  const [tab, setTab] = useState<Tab>('record');
  return (
    <>
      <div className={styles.screen}>{tab === 'record' ? <RecordScreen /> : <HistoryScreen />}</div>
      <nav aria-label="画面の切り替え" className={styles.nav}>
        <button type="button" aria-current={tab === 'record' ? 'page' : undefined} onClick={() => setTab('record')}>
          録音
        </button>
        <button type="button" aria-current={tab === 'history' ? 'page' : undefined} onClick={() => setTab('history')}>
          履歴
        </button>
      </nav>
    </>
  );
}
