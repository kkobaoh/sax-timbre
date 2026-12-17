import { expect, test } from '@playwright/test';

/** IndexedDB の結合テスト：スキーマ v1 のストアと索引が作られている（07 §7.2） */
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
  expect(schema.version).toBe(1);
  expect(schema.stores).toEqual(['analyses', 'audio', 'playingStyles', 'prefs', 'recordings', 'references', 'settings']);
  expect(schema.detail['recordings']).toEqual({ keyPath: 'id', indexes: ['createdAt', 'note', 'noteCreatedAt'] });
  expect(schema.detail['analyses']).toEqual({ keyPath: 'recordingId', indexes: ['analysisVersion'] });
  expect(schema.detail['references']!.keyPath).toBe('note');
});
