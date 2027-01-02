import type { LevelReading } from '../../application/usecases/recorder.ts';
import type { MicSettings } from '../../domain/model/mic.ts';
import { LevelMeter } from './LevelMeter.tsx';
import { MicStatus } from './MicStatus.tsx';
import { Sheet } from './SelectionSheets.tsx';
import styles from './Panel.module.css';

/** 「音量とマイク」のシート（03 §3.1） */
export function LevelSheet({ level, mic, sampleRate, onClose }: { level: LevelReading | null; mic: MicSettings; sampleRate: number; onClose: () => void }) {
  return (
    <Sheet title="音量とマイク" onClose={onClose}>
      <LevelMeter level={level} />
      <MicStatus mic={mic} />
      <p className={styles.note}>サンプルレート {sampleRate} Hz</p>
    </Sheet>
  );
}
