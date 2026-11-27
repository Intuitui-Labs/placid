import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import solid from '@solidjs/vite-plugin';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';

export default defineConfig({
  plugins: [
    react({
      exclude: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/]/],
      refreshExclude: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/]/],
    }),
    svelte(),
    solid({
      include: [/src[\\/]viewer[\\/]engines[\\/]solid[\\/].*\.[tj]sx$/],
    }),
    viteSingleFile(),
  ],
  resolve: {
    alias: {
      '@intuitui-labs/placid/browser': path.resolve(import.meta.dirname, 'src/pipeline/browser.ts'),
      '@intuitui-labs/placid/deps': path.resolve(import.meta.dirname, 'src/pipeline/deps/index.ts'),
      '@intuitui-labs/placid': path.resolve(import.meta.dirname, 'src/pipeline/index.ts'),
      './ReactodiaExplorer': path.resolve(import.meta.dirname, 'src/mcp-app/ReactodiaStub.tsx'),
    },
  },
  build: {
    outDir: 'dist-mcp',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'index.mcp.html'),
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
