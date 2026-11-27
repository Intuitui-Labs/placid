import path from 'node:path';
import { bootstrapCodebasePack } from '../../pipeline/bootstrap.js';
import type { CatalogAudience, CatalogEntryKind, CatalogIntent, CatalogLevel } from '../../pipeline/catalog.js';
import { runExtractionPipeline } from '../../pipeline/cli.js';
import { buildLiveSystemCatalog } from '../catalogRuntime.js';
import type { MetaAtlasStore } from '../db.js';
import { synthesizeFasciaEdges } from '../fascia.js';
import { buildAtlasSnapshot, getPackOrActive, jsonResponse } from '../httpHelpers.js';
import { buildPackMermaid } from '../mermaidExport.js';
import { diffPackVsDisk, flushPackToDisk } from '../packExport.js';
import { listAvailablePacks, loadDomainPack } from '../packLoader.js';
import type { ChangePropagator } from '../propagator.js';
import type { OxigraphRdfService } from '../rdfStore.js';

export async function handlePackRoutes(
  req: Request,
  url: URL,
  ctx: {
    repoRoot: string;
    store: MetaAtlasStore;
    rdf: OxigraphRdfService;
    propagator: ChangePropagator;
    readOnly: boolean;
  }
): Promise<Response | null> {
  const { pathname } = url;
  const { repoRoot, store, rdf, propagator, readOnly } = ctx;

  if (pathname === '/api/engine/health' && req.method === 'GET') {
    return jsonResponse({
      ok: true,
      runtime: `bun-${Bun.version}`,
      singleServer: true,
      readOnly,
      activePack: store.getActivePackId(),
      availablePacks: listAvailablePacks(repoRoot),
    });
  }

  if (pathname === '/api/engine/packs' && req.method === 'GET') {
    const available = listAvailablePacks(repoRoot);
    return jsonResponse({
      activePack: store.getActivePackId(),
      available,
      codePacks: available.filter((pid) => store.getPackManifest(pid)?.pack_kind === 'codebase' || pid === 'placid'),
      loaded: store.listPacks(),
    });
  }

  if (pathname === '/api/engine/packs/init' && req.method === 'POST') {
    try {
      const body = (await req.json()) as {
        packId: string;
        repoPath?: string;
        targetId?: string;
        title?: string;
        overwrite?: boolean;
        extract?: boolean;
        activate?: boolean;
      };
      const targetRepo = body.repoPath ? path.resolve(body.repoPath) : repoRoot;
      if (body.extract) {
        await runExtractionPipeline({ repoRoot: targetRepo, targetId: body.targetId });
      }
      const bootstrapped = bootstrapCodebasePack({
        packId: body.packId,
        targetRepoRoot: targetRepo,
        packsOutputRoot: repoRoot,
        targetId: body.targetId,
        title: body.title,
        overwrite: body.overwrite,
      });
      const manifest = loadDomainPack(repoRoot, bootstrapped.packId);
      store.seedPack(manifest, body.activate !== false);
      synthesizeFasciaEdges(store, bootstrapped.packId);
      rdf.syncPack(store, bootstrapped.packId);
      propagator.emitPublic(bootstrapped.packId, 'pack_bootstrapped', bootstrapped.packId, {
        targetRepo,
        discoveredPackages: bootstrapped.discoveredPackages,
      });
      return jsonResponse({ ...bootstrapped, snapshot: buildAtlasSnapshot(store, propagator, bootstrapped.packId) }, 201);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  const diffMatch = pathname.match(/^\/api\/engine\/packs\/([a-zA-Z0-9_-]+)\/diff$/);
  if (diffMatch && req.method === 'GET') {
    try {
      return jsonResponse(diffPackVsDisk(repoRoot, store, diffMatch[1]!));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  const flushMatch = pathname.match(/^\/api\/engine\/packs\/([a-zA-Z0-9_-]+)\/flush$/);
  if (flushMatch && req.method === 'POST') {
    try {
      const body = (await req.json().catch(() => ({}))) as { dryRun?: boolean; writeTtl?: boolean };
      return jsonResponse(
        flushPackToDisk(repoRoot, store, rdf, propagator, flushMatch[1]!, {
          dryRun: body.dryRun,
          writeTtl: body.writeTtl,
        })
      );
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  const activateMatch = pathname.match(/^\/api\/engine\/packs\/([a-zA-Z0-9_-]+)\/activate$/);
  if (activateMatch && req.method === 'POST') {
    const packId = activateMatch[1]!;
    try {
      const reload = url.searchParams.get('reload') === '1';
      if (reload || !store.getPackManifest(packId)) {
        const manifest = loadDomainPack(repoRoot, packId);
        store.seedPack(manifest, true);
      } else {
        store.setActivePackId(packId);
      }
      synthesizeFasciaEdges(store, packId);
      rdf.syncPack(store, packId);
      store.appendChangeEvent(packId, 'pack_activated', packId, { packId, reload });
      return jsonResponse(buildAtlasSnapshot(store, propagator, packId));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 404);
    }
  }

  if (pathname === '/api/engine/catalog' && req.method === 'GET') {
    const packId = getPackOrActive(store, url);
    return jsonResponse(
      buildLiveSystemCatalog({
        repoRoot,
        store,
        propagator,
        packId,
        filter: {
          level: (url.searchParams.get('level') ?? 'all') as CatalogLevel | 'all',
          audience: (url.searchParams.get('audience') ?? 'all') as CatalogAudience | 'all',
          intent: (url.searchParams.get('intent') ?? 'all') as CatalogIntent | 'all',
          kind: (url.searchParams.get('kind') ?? 'all') as CatalogEntryKind | 'all',
          query: url.searchParams.get('q') ?? undefined,
        },
        forceRefresh: url.searchParams.get('refresh') === '1',
      })
    );
  }

  if (pathname === '/api/engine/atlas' && req.method === 'GET') {
    const packId = getPackOrActive(store, url);
    if (!store.getPackManifest(packId)) {
      return jsonResponse({ error: `Pack "${packId}" not loaded` }, 404);
    }
    return jsonResponse(buildAtlasSnapshot(store, propagator, packId));
  }

  if (pathname === '/api/engine/mermaid' && (req.method === 'GET' || req.method === 'POST')) {
    const packId = getPackOrActive(store, url);
    const skin = (url.searchParams.get('skin') ?? 'workflow') as
      | 'workflow'
      | 'ontology'
      | 'mindmap'
      | 'architecture'
      | 'bpmn';
    return jsonResponse(buildPackMermaid(store, propagator, packId, skin));
  }

  return null;
}
