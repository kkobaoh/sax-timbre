import type { AudioFileExporter } from '../../application/ports/AudioFileExporter.ts';
import { encodeWav16 } from './wav.ts';

/** WAVを作り、ブラウザのダウンロードとして端末に保存する（外部には送らない：N-06） */
export class DownloadWavExporter implements AudioFileExporter {
  async exportWav(fileName: string, samples: Float32Array, sampleRate: number): Promise<void> {
    const bytes = encodeWav16(samples, sampleRate);
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }));
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.append(a);
      a.click();
      a.remove();
    } finally {
      // ダウンロードが始まる前に消さないよう少し待つ
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  }
}
