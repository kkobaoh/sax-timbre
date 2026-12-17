/**
 * 層の依存方向を検査する（08-architecture.md §8.2）。違反があれば npm run build が失敗する。
 * 依存は外側から内側への一方向：presentation / infrastructure → application → domain
 */
const TEST = '\\.test\\.tsx?$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-depends-on-nothing-outside',
      comment: 'domain は他の層に依存しない',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(application|infrastructure|presentation|composition)/' },
    },
    {
      name: 'application-depends-only-on-domain',
      comment: 'application は domain だけに依存する',
      severity: 'error',
      from: { path: '^src/application/' },
      to: { path: '^src/(infrastructure|presentation|composition)/' },
    },
    {
      name: 'inner-layers-no-packages',
      comment: 'domain・application は外部パッケージ（React、idb など）を使わない。テストの vitest だけは許す',
      severity: 'error',
      from: { path: '^src/(domain|application)/', pathNot: TEST },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-no-pkg', 'npm-unknown', 'core'] },
    },
    {
      name: 'presentation-not-to-infrastructure',
      comment: '画面は infrastructure を直接使わず、composition root から受け取る',
      severity: 'error',
      from: { path: '^src/presentation/' },
      to: { path: '^src/(infrastructure|composition)/' },
    },
    {
      name: 'infrastructure-not-to-presentation',
      severity: 'error',
      from: { path: '^src/infrastructure/' },
      to: { path: '^src/(presentation|composition)/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default', 'types'] },
  },
};
