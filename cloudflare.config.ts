import { defineConfig } from 'cf/config';

/** 静的ファイルの配信だけを行う（Workers Static Assets）。録音や解析はすべて端末内で行い、外部に送らない */
export default defineConfig({
  worker: {
    name: 'sax-timbre',
    compatibilityDate: '2026-12-01',
    // 3つとも省かない。省くとデプロイのたびに初期値になり、止めた workers.dev の本番URLが有効に戻ることがある
    domains: [{ hostname: 'sax.kkobaoh.com', production: true, previews: false }],
    workersDev: false,
    previewUrls: true,
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
});
