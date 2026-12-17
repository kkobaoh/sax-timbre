import type { CapturedRecording } from '../../domain/model/capture.ts';
import type { AudioFileExporter } from '../ports/AudioFileExporter.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** 書き出すファイル名。端末の時刻で sax-timbre-YYYYMMDD-HHMMSS.wav */
export function wavFileName(startedAt: Date): string {
  const d = startedAt;
  return `sax-timbre-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.wav`;
}

/** 1件をWAVで書き出す（F-04） */
export async function exportRecordingWav(exporter: AudioFileExporter, rec: CapturedRecording): Promise<string> {
  const name = wavFileName(rec.startedAt);
  await exporter.exportWav(name, rec.samples, rec.sampleRate);
  return name;
}
