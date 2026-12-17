/** 1件の録音をWAVファイルとして端末に保存する（F-04） */
export interface AudioFileExporter {
  exportWav(fileName: string, samples: Float32Array, sampleRate: number): Promise<void>;
}
