import { defineConfig } from 'cf/config';

/** 静的ファイルの配信だけを行う（Workers Static Assets）。録音や解析はすべて端末内で行い、外部に送らない */
export default defineConfig({
  worker: {
    name: 'sax-timbre',
    compatibilityDate: '2026-12-01',
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
});
