import { defineConfig, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import applicationConfiguration from '../configuration/src/data/config/application.json';

declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@sipxdao$/, replacement: fileURLToPath(new URL('../../../sipXdao/build/client/index.js', import.meta.url)) }],
  },
  server: {
    fs: {
      allow: [
        searchForWorkspaceRoot(fileURLToPath(new URL('.', import.meta.url))),
        fileURLToPath(new URL('../../../dao', import.meta.url)),
        fileURLToPath(new URL('../../../sipXdao', import.meta.url)),
        fileURLToPath(new URL('../../../sipXconfig/web/src/org/sipfoundry/sipxconfig/site/skin', import.meta.url)),
      ],
    },
    proxy: process.env.VITE_TARGET === 'emulator'
      ? { '/sipxapp': applicationConfiguration.emulator.listener.protocol + '://' + applicationConfiguration.emulator.listener.host + ':' + applicationConfiguration.emulator.listener.port }
      : undefined,
  },
  base: './',
  build: {
    outDir: process.env.SIPX_MAKE_BUILD
      ? '../../../build/sipXapp/dist'
      : 'build',
    emptyOutDir: true,
  },
});
