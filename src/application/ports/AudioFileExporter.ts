/** 1件の録音をWAVファイルとして端末に保存する（F-04） */
export interface AudioFileExporter {
  exportWav(fileName: string, samples: Float32Array, sampleRate: number): Promise<void>;
  /** 16bit の音声を順につないで1つのWAVにする。長い録音を広げずに書き出す（F-42） */
  exportPcm16(fileName: string, parts: ArrayBuffer[], sampleRate: number): Promise<void>;
}
