/* global module */
module.exports = {
  apps: [
    {
      name: 'az-fashion-api',
      cwd: '/srv/az-fashion',
      script: 'scripts/start-production.sh',
      interpreter: 'bash',
      env: { NODE_ENV: 'production' },
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      time: true,
    },
    {
      // The storefront owns the site root; nginx proxies / to this process and
      // serves the dashboard build (apps/web/dist/admin) under /admin.
      name: 'az-fashion-store',
      cwd: '/srv/az-fashion/apps/store',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3100',
      // The store renders its pages on the server, so it needs the API's local
      // address; without it every server-side fetch("/api/...") has no base URL.
      env: { NODE_ENV: 'production', PORT: '3100', API_URL: 'http://127.0.0.1:3001' },
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      time: true,
    },
  ],
};
