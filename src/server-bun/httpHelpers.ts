import fs from 'node:fs';
import path from 'node:path';
import { isWithinCanonicalRoot } from '../pipeline/repoSecurity.js';
import type { MetaAtlasStore } from './db.js';
import type { ChangePropagator } from './propagator.js';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
};

const STATIC_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export function getPackOrActive(store: MetaAtlasStore, url: URL): string {
  return url.searchParams.get('pack') ?? store.getActivePackId() ?? 'business-erp';
}

export function buildAtlasSnapshot(store: MetaAtlasStore, propagator: ChangePropagator, packId: string) {
  const manifest = store.getPackManifest(packId);
  return {
    pack_id: packId,
    manifest,
    holons: store.listHolons(packId),
    relators: store.listRelators(packId),
    stocks: store.listStocks(packId),
    flows: store.listFlows(packId),
    atoms: store.listAtoms(packId),
    rulings: store.listRulings(packId),
    work_items: store.listWorkNodes(packId),
    impact_edges: store.listImpactEdges(packId),
    cpm: propagator.getCpmSchedule(packId),
    staleness: store.listStaleness(packId),
    receipts: store.listVerificationReceipts(packId, 20),
    latest_simulation: store.getLatestSimulation(packId),
  };
}

/**
 * Safely serves compiled Vite assets from `dist/` under canonical root containment.
 */
export function serveStaticDistFile(distDir: string, pathname: string): Response | null {
  if (pathname.startsWith('/api/')) return null;
  if (!fs.existsSync(distDir)) return null;

  const canonicalDist = fs.realpathSync(path.resolve(distDir));
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  let candidate = path.resolve(canonicalDist, rel);

  if (!isWithinCanonicalRoot(canonicalDist, candidate)) {
    return new Response('Forbidden', { status: 403 });
  }
  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    const fallback = path.resolve(canonicalDist, 'index.html');
    if (!fs.existsSync(fallback)) return null;
    candidate = fallback;
  }

  const realFile = fs.realpathSync(candidate);
  if (!isWithinCanonicalRoot(canonicalDist, realFile)) {
    return new Response('Forbidden', { status: 403 });
  }

  const ext = path.extname(realFile).toLowerCase();
  const mime = STATIC_MIME[ext] ?? 'application/octet-stream';
  return new Response(Bun.file(realFile), {
    status: 200,
    headers: { 'Content-Type': mime },
  });
}
