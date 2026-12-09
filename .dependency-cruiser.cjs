/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-cross-module-repository-imports',
      severity: 'error',
      comment: 'Modules may only communicate via public services or domain events (D-1).',
      from: { path: '^apps/api/src/modules/([^/]+)/' },
      to: {
        path: '^apps/api/src/modules/(?!$1/)[^/]+/.*repository\\.ts$',
      },
    },
    {
      name: 'no-platform-to-tenant-domain-imports',
      severity: 'error',
      from: { path: '^apps/api/src/modules/platform/' },
      to: { path: '^apps/api/src/modules/(procurement|finance|inventory|sales|hrms)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.base.json' },
  },
};
