import { expect, test } from '@playwright/test';

/** IndexedDB の結合テスト：スキーマ v2 のストアと索引が作られている（07 §7.2） */
test('IndexedDB のストアと索引', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'マイクをオンにする' }).waitFor();
  const schema = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('sax-timbre');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const stores = [...db.objectStoreNames].sort();
    const tx = db.transaction(stores, 'readonly');
    const detail = Object.fromEntries(stores.map((s) => {
      const st = tx.objectStore(s);
      return [s, { keyPath: st.keyPath, indexes: [...st.indexNames].sort() }];
    }));
    const version = db.version;
    db.close();
    return { version, stores, detail };
  });
  expect(schema.version).toBe(2);
  expect(schema.stores).toEqual(['analyses', 'audio', 'longtones', 'playingStyles', 'prefs', 'recordings', 'references', 'settings']);
  expect(schema.detail['recordings']).toEqual({ keyPath: 'id', indexes: ['createdAt', 'note', 'noteCreatedAt'] });
  expect(schema.detail['analyses']).toEqual({ keyPath: 'recordingId', indexes: ['analysisVersion'] });
  expect(schema.detail['longtones']).toEqual({ keyPath: 'id', indexes: ['startedAt'] });
  expect(schema.detail['references']!.keyPath).toBe('note');
});

test('版1から版2へ移行しても、今ある録音と設定が残る', async ({ page }) => {
  // アプリより先に、版1の DB を作っておく（画面のない静的ファイルを開く）
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('sax-timbre', 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const name of ['settings', 'playingStyles', 'audio']) d.createObjectStore(name, { keyPath: 'id' });
        const rec = d.createObjectStore('recordings', { keyPath: 'id' });
        rec.createIndex('note', 'note');
        rec.createIndex('createdAt', 'createdAt');
        rec.createIndex('noteCreatedAt', ['note', 'createdAt']);
        d.createObjectStore('analyses', { keyPath: 'recordingId' }).createIndex('analysisVersion', 'analysisVersion');
        d.createObjectStore('references', { keyPath: 'note' });
        d.createObjectStore('prefs');
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const tx = db.transaction(['recordings', 'audio', 'prefs'], 'readwrite');
    tx.objectStore('recordings').put({
      id: 'old', createdAt: '2026-12-20T01:00:00.000Z', note: 'G4', settingId: null, playingStyleId: null, audioId: 'old-audio', takes: [{ start: 0, end: 10 }],
      clipped: { any: false, takes: [] }, dropouts: 0, mic: null, sampleRate: 48000,
    });
    tx.objectStore('audio').put({ id: 'old-audio', sampleRate: 48000, pcm16: new ArrayBuffer(20) });
    tx.objectStore('prefs').put({ referencePitchHz: 440 }, 'prefs');
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await page.goto('/');
  await page.getByRole('navigation', { name: '画面の切り替え' }).getByRole('button', { name: '分析' }).click();
  await expect(page.getByRole('list', { name: '保存した録音' }).getByRole('listitem')).toHaveCount(1);
  const after = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res) => { const r = indexedDB.open('sax-timbre'); r.onsuccess = () => res(r.result); });
    const get = (store: string, key: string) => new Promise<unknown>((res) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); });
    const audio = (await get('audio', 'old-audio')) as { pcm16: ArrayBuffer };
    const prefs = (await get('prefs', 'prefs')) as { referencePitchHz: number };
    const out = { version: db.version, bytes: audio.pcm16.byteLength, hz: prefs.referencePitchHz };
    db.close();
    return out;
  });
  expect(after).toEqual({ version: 2, bytes: 20, hz: 440 });
});
