import fs from 'node:fs';
import path from 'node:path';
import type { MetaAtlasStore } from '../db.js';
import { CORS_HEADERS, getPackOrActive, jsonResponse } from '../httpHelpers.js';
import type { ChangePropagator } from '../propagator.js';
import {
  extractEntityFieldUpdatesFromTurtle,
  OxigraphRdfService,
  resolveEntityRef,
  serializeEntityToTurtle,
} from '../rdfStore.js';
import { runPyShaclCheck } from '../verifiers.js';
import { type WorkspaceWatcher, syncGitDiffToFascia } from '../workspaceWatcher.js';
import { runChangeRadar } from '../../pipeline/changeRadar.js';

export async function handleRdfAndWatchRoutes(
  req: Request,
  url: URL,
  ctx: {
    repoRoot: string;
    store: MetaAtlasStore;
    rdf: OxigraphRdfService;
    propagator: ChangePropagator;
    watcher: WorkspaceWatcher;
  }
): Promise<Response | null> {
  const { pathname } = url;
  const { repoRoot, store, rdf, propagator, watcher } = ctx;

  if (pathname === '/api/engine/watch/status' && req.method === 'GET') {
    return jsonResponse(watcher.getStatus());
  }

  if (pathname === '/api/engine/watch/toggle' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as { enabled?: boolean };
    const next = body.enabled ?? !watcher.isRunning();
    if (next) watcher.start();
    else watcher.stop();
    return jsonResponse(watcher.getStatus());
  }

  if (pathname === '/api/engine/watch/sync-diff' && req.method === 'POST') {
    try {
      return jsonResponse(syncGitDiffToFascia(repoRoot, store, propagator, getPackOrActive(store, url)));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  if (pathname === '/api/engine/change-radar' && (req.method === 'GET' || req.method === 'POST')) {
    try {
      let changedFiles: string[] | undefined;
      const filesParam = url.searchParams.get('files');
      if (filesParam) {
        changedFiles = filesParam.split(',').map((s) => s.trim()).filter(Boolean);
      } else if (req.method === 'POST') {
        const body = (await req.json().catch(() => ({}))) as { files?: string[] };
        if (Array.isArray(body.files)) changedFiles = body.files;
      }
      return jsonResponse(runChangeRadar({ repoRoot, changedFiles }));
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  if (pathname === '/api/sparql' && (req.method === 'GET' || req.method === 'POST')) {
    const packId = getPackOrActive(store, url);
    let query = url.searchParams.get('query') ?? '';
    if (!query && req.method === 'POST') {
      const ct = req.headers.get('content-type') ?? '';
      const text = await req.text();
      if (ct.includes('application/x-www-form-urlencoded')) {
        query = new URLSearchParams(text).get('query') ?? '';
      } else if (ct.includes('application/json')) {
        query = (JSON.parse(text) as { query?: string }).query ?? '';
      } else {
        query = text;
      }
    }
    if (!query.trim()) return jsonResponse({ error: 'Missing SPARQL query parameter' }, 400);
    try {
      return new Response(JSON.stringify(rdf.querySparql(store, packId, query)), {
        status: 200,
        headers: { 'Content-Type': 'application/sparql-results+json; charset=utf-8', ...CORS_HEADERS },
      });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  if (pathname === '/api/ontology/pack-ttl' && req.method === 'GET') {
    return new Response(rdf.getTurtle(store, getPackOrActive(store, url)), {
      headers: { 'Content-Type': 'text/turtle; charset=utf-8', ...CORS_HEADERS },
    });
  }

  if (pathname === '/api/ontology/shacl' && req.method === 'GET') {
    const shaclPath = path.join(repoRoot, 'ontology', 'meta-constraints.shacl.ttl');
    if (fs.existsSync(shaclPath)) {
      return new Response(fs.readFileSync(shaclPath, 'utf8'), {
        headers: { 'Content-Type': 'text/turtle; charset=utf-8', ...CORS_HEADERS },
      });
    }
    return jsonResponse({ error: 'SHACL shapes not found' }, 404);
  }

  if (pathname === '/api/ontology/entity-ttl' && req.method === 'GET') {
    const packId = getPackOrActive(store, url);
    const entityId = url.searchParams.get('id') ?? '';
    const info = serializeEntityToTurtle(store, packId, entityId);
    if (!info) return jsonResponse({ error: `Entity "${entityId}" not found in pack "${packId}"` }, 404);
    return jsonResponse(info);
  }

  if (pathname === '/api/engine/rdf/apply' && req.method === 'POST') {
    const packId = getPackOrActive(store, url);
    const body = (await req.json()) as { targetId: string; turtle: string };
    const ref = resolveEntityRef(store, packId, body.targetId);
    if (!ref) return jsonResponse({ error: `Entity "${body.targetId}" not found in pack "${packId}"` }, 404);

    let fields: Record<string, string | number>;
    try {
      fields = extractEntityFieldUpdatesFromTurtle(body.turtle, ref.uri);
    } catch (err) {
      return jsonResponse({ error: `Invalid Turtle syntax: ${err instanceof Error ? err.message : String(err)}` }, 400);
    }

    const shaclRes = await runPyShaclCheck(repoRoot, body.turtle, path.join('ontology', 'meta-constraints.shacl.ttl'));
    if (!shaclRes.passed) return jsonResponse({ error: shaclRes.summary, details: shaclRes.details }, 422);

    if (ref.kind === 'atom') {
      store.updateAtom(packId, body.targetId, {
        statement: typeof fields.statement === 'string' ? fields.statement : undefined,
        formal_expr: typeof fields.formal_expr === 'string' ? fields.formal_expr : undefined,
        ruling_status: fields.ruling_status === 'R' || fields.ruling_status === 'T' ? fields.ruling_status : undefined,
      });
    } else if (ref.kind === 'relator') {
      store.updateRelator(packId, body.targetId, {
        state: typeof fields.state === 'string' ? fields.state : undefined,
        polarity: typeof fields.polarity === 'string' ? fields.polarity : undefined,
      });
    } else if (ref.kind === 'work_item') {
      store.updateWorkItemSchedule(packId, body.targetId, {
        title: typeof fields.title === 'string' ? fields.title : undefined,
        status: typeof fields.status === 'string' ? fields.status : undefined,
        duration_ms: typeof fields.duration_ms === 'number' ? fields.duration_ms : undefined,
      });
    } else if (ref.kind === 'holon') {
      store.updateHolon(packId, body.targetId, {
        label: typeof fields.label === 'string' ? fields.label : undefined,
        description: typeof fields.description === 'string' ? fields.description : undefined,
        rung_id: typeof fields.rung_id === 'string' ? fields.rung_id : undefined,
      });
    }

    const prop = propagator.propagateChange(packId, {
      sourceId: body.targetId,
      changeType: 'rdf_entity_updated',
      summary: `Applied SHACL-validated RDF edit to "${body.targetId}"`,
    });
    return jsonResponse({ ok: true, targetId: body.targetId, impact: prop.impactPlan, cpm: prop.cpm, staleness: prop.staleness });
  }

  if (pathname === '/api/events/stream' && req.method === 'GET') {
    const packId = url.searchParams.get('pack') ?? undefined;
    const sinceSeq = Number.parseInt(req.headers.get('last-event-id') ?? url.searchParams.get('since') ?? '0', 10) || 0;

    let unsub: (() => void) | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(': connected\n\n'));
        const sendEvent = (evt: { seq_num: number; event_type: string }) => {
          controller.enqueue(encoder.encode(`id: ${evt.seq_num}\nevent: ${evt.event_type}\ndata: ${JSON.stringify(evt)}\n\n`));
        };
        for (const past of store.listChangeEventsSince(sinceSeq, packId)) sendEvent(past);
        unsub = propagator.subscribe((evt) => {
          if (!packId || evt.pack_id === packId) sendEvent(evt);
        });
        heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': heartbeat\n\n'));
          } catch {
            if (heartbeat) clearInterval(heartbeat);
          }
        }, 15000);
      },
      cancel() {
        unsub?.();
        if (heartbeat) clearInterval(heartbeat);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        ...CORS_HEADERS,
      },
    });
  }

  return null;
}
