import path from 'node:path';
import { MetaAtlasStore } from './db.js';
import { synthesizeFasciaEdges } from './fascia.js';
import { CORS_HEADERS, jsonResponse, serveStaticDistFile } from './httpHelpers.js';
import { listAvailablePacks, loadDomainPack } from './packLoader.js';
import { ChangePropagator } from './propagator.js';
import { OxigraphRdfService } from './rdfStore.js';
import { createBunCodeGraphHandler } from './routes/codeGraphRoutes.js';
import { handleCoexecRoutes } from './routes/coexecRoutes.js';
import { handlePackRoutes } from './routes/packRoutes.js';
import { handleProjectRoutes } from './routes/projectRoutes.js';
import { handleRdfAndWatchRoutes } from './routes/rdfAndWatchRoutes.js';
import { handleSdlcRoutes } from './routes/sdlcRoutes.js';
import { WorkspaceWatcher } from './workspaceWatcher.js';

export interface BunAtlasServer {
  store: MetaAtlasStore;
  rdf: OxigraphRdfService;
  propagator: ChangePropagator;
  watcher: WorkspaceWatcher;
  handleRequest: (req: Request) => Promise<Response>;
  start: () => ReturnType<typeof Bun.serve>;
}

export function createBunAtlasServer(opts: {
  repoRoot: string;
  dbPath?: string;
  port?: number;
  initialPackId?: string;
  watch?: boolean;
  readOnly?: boolean;
  distDir?: string;
}): BunAtlasServer {
  const repoRoot = path.resolve(opts.repoRoot);
  const distDir = opts.distDir ?? path.join(repoRoot, 'dist');
  const readOnly =
    opts.readOnly ?? !(process.env.GRAPH_ALLOW_MUTATIONS === 'true' || process.env.GRAPH_ALLOW_FILE_WRITE === 'true');
  const store = new MetaAtlasStore(opts.dbPath ?? path.join(repoRoot, '.tmp', 'placid_meta.sqlite'));
  const rdf = new OxigraphRdfService();
  const propagator = new ChangePropagator(repoRoot, store, rdf);
  const watcher = new WorkspaceWatcher(repoRoot, store, propagator);
  if (opts.watch) watcher.start();

  const available = listAvailablePacks(repoRoot);
  for (const packId of available) {
    if (!store.getPackManifest(packId)) {
      store.seedPack(loadDomainPack(repoRoot, packId), false);
    }
    synthesizeFasciaEdges(store, packId);
    rdf.syncPack(store, packId);
  }
  const activePack =
    opts.initialPackId ??
    store.getActivePackId() ??
    (available.includes('business-erp') ? 'business-erp' : available[0] ?? 'placid');
  if (activePack) store.setActivePackId(activePack);

  const codeGraphHandler = createBunCodeGraphHandler(repoRoot, { readOnly });

  const handleRequest = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...CORS_HEADERS,
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Last-Event-ID',
        },
      });
    }

    const r1 = await handlePackRoutes(req, url, { repoRoot, store, rdf, propagator, readOnly });
    if (r1) return r1;

    const r2 = await handleCoexecRoutes(req, url, { repoRoot, store, propagator });
    if (r2) return r2;

    const rSdlc = await handleSdlcRoutes(req, url, { repoRoot, store });
    if (rSdlc) return rSdlc;

    const rProj = await handleProjectRoutes(req, url, { store, propagator });
    if (rProj) return rProj;

    const r3 = await handleRdfAndWatchRoutes(req, url, { repoRoot, store, rdf, propagator, watcher });
    if (r3) return r3;

    const r4 = await codeGraphHandler(req, url);
    if (r4) return r4;

    if (req.method === 'GET' || req.method === 'HEAD') {
      const staticRes = serveStaticDistFile(distDir, url.pathname);
      if (staticRes) return staticRes;
    }

    return jsonResponse({ error: `Not found: ${req.method} ${url.pathname}` }, 404);
  };

  const port = opts.port ?? Number(process.env.PORT ?? process.env.PLACID_BUN_PORT ?? 4312);
  const start = () => Bun.serve({ port, idleTimeout: 0, fetch: handleRequest });
  return { store, rdf, propagator, watcher, handleRequest, start };
}

if (import.meta.main) {
  const portFlagIdx = process.argv.indexOf('--port');
  const cliPort = portFlagIdx >= 0 ? Number(process.argv[portFlagIdx + 1]) : undefined;
  const repoRoot = path.resolve(process.env.GRAPH_TARGET_REPO ?? path.resolve(import.meta.dir, '..', '..'));
  const port = cliPort || Number(process.env.PORT ?? process.env.PLACID_BUN_PORT ?? 4312);
  const watch = process.env.PLACID_WATCH !== '0';
  const app = createBunAtlasServer({ repoRoot, port, watch });
  const srv = app.start();
  console.log(
    `[placid-bun] Unified single server listening on http://127.0.0.1:${srv.port} (activePack=${app.store.getActivePackId()}, watch=${app.watcher.isRunning()})`
  );
}
