import { describe, expect, it } from 'vitest';
import type { CapturedRecording } from '../../domain/model/capture.ts';
import { toMicSettings } from '../../domain/model/mic.ts';
import { RecordingExporter } from '../testing/fakes.ts';
import { exportRecordingWav, wavFileName } from './exportRecordingWav.ts';

describe('exportRecordingWav', () => {
  it('端末の時刻のファイル名で、音声とサンプルレートを渡す', async () => {
    const exporter = new RecordingExporter();
    const startedAt = new Date(2026, 11, 7, 9, 5, 3); // 端末の時刻
    const rec: CapturedRecording = {
      startedAt, sampleRate: 44100, samples: new Float32Array([0, 0.5]),
      mic: toMicSettings({}), clipped: false, dropouts: 0, reachedLimit: false, levelTrack: [],
    };
    const name = await exportRecordingWav(exporter, rec);
    expect(name).toBe('sax-timbre-20261207-090503.wav');
    expect(wavFileName(startedAt)).toBe(name);
    expect(exporter.calls).toEqual([{ fileName: name, samples: rec.samples, sampleRate: 44100 }]);
  });
});
