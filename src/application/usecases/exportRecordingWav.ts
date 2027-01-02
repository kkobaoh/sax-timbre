import type { CapturedRecording } from '../../domain/model/capture.ts';
import type { WrittenNote } from '../../domain/music/note.ts';
import type { AudioFileExporter } from '../ports/AudioFileExporter.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** ファイル名に使う端末の時刻（yyyyMMdd-HHmmss） */
export function fileStamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** 書き出すファイル名。端末の時刻で sax_<記譜音>_<yyyyMMdd-HHmmss>.wav（07 §7.4） */
export function wavFileName(startedAt: Date, note: WrittenNote): string {
  return `sax_${note}_${fileStamp(startedAt)}.wav`;
}

/** 1件をWAVで書き出す（F-04） */
export async function exportRecordingWav(exporter: AudioFileExporter, rec: Pick<CapturedRecording, 'startedAt' | 'samples' | 'sampleRate'>, note: WrittenNote): Promise<string> {
  const name = wavFileName(rec.startedAt, note);
  await exporter.exportWav(name, rec.samples, rec.sampleRate);
  return name;
}
