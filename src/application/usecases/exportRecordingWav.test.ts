import { describe, expect, it } from 'vitest';
import { RecordingExporter } from '../testing/fakes.ts';
import { exportRecordingWav, wavFileName } from './exportRecordingWav.ts';

describe('exportRecordingWav', () => {
  it('端末の時刻のファイル名で、音声とサンプルレートを渡す', async () => {
    const exporter = new RecordingExporter();
    const startedAt = new Date(2026, 11, 7, 9, 5, 3); // 端末の時刻
    const rec = { startedAt, sampleRate: 44100, samples: new Float32Array([0, 0.5]) };
    const name = await exportRecordingWav(exporter, rec, 'G4');
    expect(name).toBe('sax_G4_20261207-090503.wav');
    expect(wavFileName(startedAt, 'G4')).toBe(name);
    expect(exporter.calls).toEqual([{ fileName: name, samples: rec.samples, sampleRate: 44100 }]);
  });
});
