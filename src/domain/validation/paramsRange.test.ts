import { describe, expect, it } from 'vitest';
import { changedKeys, DEFAULT_LAB_PARAMS, labParamsToJson, parseLabParams, validateLabParams } from './paramsRange.ts';

describe('パラメータの範囲と JSON', () => {
  it('正式な値は有効', () => {
    expect(validateLabParams(DEFAULT_LAB_PARAMS)).toEqual([]);
    expect(changedKeys(DEFAULT_LAB_PARAMS)).toEqual([]);
  });
  it('範囲外・選択肢外・大小関係を指摘する', () => {
    const p = { analysis: { ...DEFAULT_LAB_PARAMS.analysis, harmonicBandwidth: 0.6, fftSize: 5000 as 4096, minHz: 500, maxHz: 450 }, segmentation: DEFAULT_LAB_PARAMS.segmentation };
    const e = validateLabParams(p);
    expect(e.some((m) => m.includes('harmonicBandwidth'))).toBe(true);
    expect(e.some((m) => m.includes('fftSize'))).toBe(true);
    expect(e).toContain('探索範囲の下限は上限より小さくしてください');
  });
  it('JSON にして読むと同じ値に戻る。足りない項目は正式な値', () => {
    const p = { ...DEFAULT_LAB_PARAMS, analysis: { ...DEFAULT_LAB_PARAMS.analysis, harmonicBandwidth: 0.1 } };
    expect(parseLabParams(labParamsToJson(p))).toEqual({ ok: true, params: p });
    expect(parseLabParams('{"analysis":{"harmonicBandwidth":0.1}}')).toEqual({ ok: true, params: p });
    expect(changedKeys(p)).toEqual(['analysis.harmonicBandwidth']);
  });
  it('読めない JSON はエラー', () => {
    expect(parseLabParams('{')).toEqual({ ok: false, errors: ['JSONとして読めません'] });
    expect(parseLabParams('{"analysis":{"yinThreshold":"x"}}').ok).toBe(false);
  });
});
