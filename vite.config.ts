import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import solid from '@solidjs/vite-plugin';
import path from 'node:path';

const targetRepoRoot = path.resolve(process.env.GRAPH_TARGET_REPO ?? import.meta.dirname);
const allowFileWrite =
  process.env.GRAPH_ALLOW_MUTATIONS === 'true' || process.env.GRAPH_ALLOW_FILE_WRITE === 'true';
const bunEngineUrl = process.env.PLACID_ENGINE_URL ?? 'http://127.0.0.1:4312';

export default defineConfig(async ({ command }) => {
  const plugins = [
    react({
      exclude: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/]/],
      refreshExclude: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/]/],
    }),
    svelte(),
    solid({
      include: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/].*\.[tj]sx$/],
    }),
  ];
  if (command === 'serve') {
    const { graphApiPlugin } = await import('./server/apiPlugin.ts');
    plugins.push(graphApiPlugin(targetRepoRoot, { readOnly: !allowFileWrite }));
  }
  return {
    plugins,
    resolve: {
      alias: {
        '@intuitui-labs/placid/browser': path.resolve(import.meta.dirname, 'src/pipeline/browser.ts'),
        '@intuitui-labs/placid/deps': path.resolve(import.meta.dirname, 'src/pipeline/deps/index.ts'),
        '@intuitui-labs/placid': path.resolve(import.meta.dirname, 'src/pipeline/index.ts'),
      },
    },
    server: {
      port: 4310,
      proxy: {
        '/api/engine': { target: bunEngineUrl, changeOrigin: true },
        '/api/sparql': { target: bunEngineUrl, changeOrigin: true },
        '/api/events': { target: bunEngineUrl, changeOrigin: true },
        '/api/ontology/pack-ttl': { target: bunEngineUrl, changeOrigin: true },
        '/api/ontology/shacl': { target: bunEngineUrl, changeOrigin: true },
        '/api/ontology/entity-ttl': { target: bunEngineUrl, changeOrigin: true },
      },
      fs: {
        allow: [import.meta.dirname, targetRepoRoot],
      },
    },
  };
});
