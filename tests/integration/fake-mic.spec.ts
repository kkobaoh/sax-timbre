import { expect, test } from '@playwright/test';
import { fakeMicLaunchOptions } from '../support/fakeMic.ts';

/**
 * 疑似マイクの挙動の確認（M0）。アプリの機能ではなく、E2Eの前提を確かめる。
 * tone-10s.wav：無音2秒＋B♭3（A=442、約234.1 Hz）の持続音10秒。48 kHz・モノラル・16bit
 */
test.use({ launchOptions: fakeMicLaunchOptions('tone-10s.wav') });

test('疑似マイクの音が、自動補正オフの制約つきでページに届く', async ({ page }, testInfo) => {
  await page.goto('/');
  const probe = await page.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    const track = stream.getAudioTracks()[0]!;
    const settings = track.getSettings();
    const ctx = new AudioContext();
    await ctx.resume();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 8192;
    src.connect(analyser);

    const buf = new Float32Array(analyser.fftSize);
    const samples: { t: number; rms: number; hz: number | null }[] = [];
    const t0 = performance.now();
    // 0.25秒ごとに6秒間：RMSと、自己相関による基音の推定
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 250));
      analyser.getFloatTimeDomainData(buf);
      let ss = 0;
      for (const x of buf) ss += x * x;
      const rms = Math.sqrt(ss / buf.length);
      let hz: number | null = null;
      if (rms > 0.01) {
        const fs = ctx.sampleRate;
        let best = 0, bestLag = 0;
        for (let lag = Math.floor(fs / 1000); lag <= Math.floor(fs / 100); lag++) {
          let s = 0;
          for (let k = 0; k + lag < buf.length; k++) s += buf[k]! * buf[k + lag]!;
          if (s > best) { best = s; bestLag = lag; }
        }
        hz = fs / bestLag;
      }
      samples.push({ t: Math.round(performance.now() - t0), rms: Number(rms.toFixed(4)), hz: hz && Number(hz.toFixed(1)) });
    }
    const result = {
      settings: {
        echoCancellation: settings.echoCancellation,
        noiseSuppression: settings.noiseSuppression,
        autoGainControl: settings.autoGainControl,
        sampleRate: settings.sampleRate,
        channelCount: settings.channelCount,
      },
      audioContextSampleRate: ctx.sampleRate,
      samples,
    };
    track.stop();
    await ctx.close();
    return result;
  });

  await testInfo.attach('fake-mic.json', { body: JSON.stringify(probe, null, 2), contentType: 'application/json' });
  console.log(JSON.stringify(probe));

  const voiced = probe.samples.filter((s) => s.hz !== null);
  expect(voiced.length).toBeGreaterThan(5);
  // 自己相関の分解能（1サンプル）程度の誤差は許す。ここでは届いていることだけ確かめる
  for (const s of voiced) expect(Math.abs(s.hz! - 234.1)).toBeLessThan(3);
});
