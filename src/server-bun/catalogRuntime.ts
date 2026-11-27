import fs from 'node:fs';
import path from 'node:path';
import {
  ARRANGEMENT_CATALOG,
  ENGINE_CATALOG,
  SKIN_CATALOG,
} from '../canvas-core/skinTokens.js';
import {
  AGENT_OPERATION_SPECS,
  UI_WORKSPACE_SPECS,
  filterCatalogEntries,
  summarizeCatalogEntries,
  type CatalogEntry,
  type CatalogFilter,
  type CatalogStatus,
  type LiveActivityPulse,
  type SystemCatalogResponse,
} from '../pipeline/catalog.js';
import type { MetaAtlasStore } from './db.js';
import { listAvailablePacks } from './packLoader.js';
import type { ChangePropagator } from './propagator.js';

interface CachedProbe {
  checkedAtMs: number;
  entries: CatalogEntry[];
}

const probeCache = new Map<string, CachedProbe>();
const PROBE_TTL_MS = 30_000;

function hasToolBinary(cmd: string): boolean {
  if (Bun.which(cmd)) return true;
  // mise-managed shims on Windows/Unix may live under mise data dir; check PATH + mise binary existence cleanly
  const miseBin = Bun.which('mise');
  if (!miseBin) return false;
  try {
    const res = Bun.spawnSync([miseBin, 'which', cmd], { stdout: 'pipe', stderr: 'pipe' });
    return res.exitCode === 0;
  } catch {
    return false;
  }
}

function resolvePythonEnv(repoRoot: string): { exists: boolean; pythonPath: string | null } {
  const winVenv = path.join(repoRoot, 'services', 'engine-py', '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return { exists: true, pythonPath: winVenv };
  const nixVenv = path.join(repoRoot, 'services', 'engine-py', '.venv', 'bin', 'python');
  if (fs.existsSync(nixVenv)) return { exists: true, pythonPath: nixVenv };
  const sysPy = Bun.which('python');
  return { exists: Boolean(sysPy), pythonPath: sysPy ?? null };
}

function probeVerifierAndAnalyzerEntries(repoRoot: string, forceRefresh = false): CatalogEntry[] {
  const existing = probeCache.get(repoRoot);
  if (!forceRefresh && existing && Date.now() - existing.checkedAtMs < PROBE_TTL_MS) {
    return existing.entries;
  }

  const hasCue = hasToolBinary('cue');
  const hasJava = hasToolBinary('java');
  const alloyJar = path.join(repoRoot, '.tools', 'alloy', 'org.alloytools.alloy.dist.jar');
  const hasAlloy = hasJava && fs.existsSync(alloyJar);
  const py = resolvePythonEnv(repoRoot);

  const checkPyModule = (mod: string): boolean => {
    if (!py.exists || !py.pythonPath) return false;
    try {
      const r = Bun.spawnSync([py.pythonPath, '-c', `import ${mod}`], { stdout: 'pipe', stderr: 'pipe' });
      return r.exitCode === 0;
    } catch {
      return false;
    }
  };

  const hasPyShacl = checkPyModule('pyshacl');
  const hasPySd = checkPyModule('pysd');

  const entries: CatalogEntry[] = [
    {
      id: 'verifier:shacl',
      label: 'W3C pySHACL Validator',
      kind: 'verifier',
      level: 'L1_constraints',
      audience: 'shared',
      intents: ['verify_invariants', 'ripple_risk'],
      status: hasPyShacl ? 'ready' : 'unavailable',
      description: 'Validates live Oxigraph / Entity RDF Turtle against ontology/meta-constraints.shacl.ttl.',
      invocation: {
        uiWorkspace: 'atlas',
        cli: 'npx tsx src/pipeline/cli.ts verify shacl',
        mcp: 'atlas_verify',
        http: 'POST /api/engine/rdf/apply',
      },
      tags: ['shacl', 'rdf', 'python'],
    },
    {
      id: 'verifier:cue',
      label: 'CUE Constraint Unifier',
      kind: 'verifier',
      level: 'L1_constraints',
      audience: 'shared',
      intents: ['verify_invariants'],
      status: hasCue ? 'ready' : 'unavailable',
      description: 'Evaluates declarative lattice policy schemas via local cue CLI.',
      invocation: {
        uiWorkspace: 'atlas',
        cli: 'npx tsx src/pipeline/cli.ts verify cue',
        mcp: 'atlas_verify',
        http: 'POST /api/engine/verify/all',
      },
      tags: ['cue', 'policy'],
    },
    {
      id: 'verifier:alloy',
      label: 'Alloy 6 Relational Checker',
      kind: 'verifier',
      level: 'L1_constraints',
      audience: 'shared',
      intents: ['verify_invariants'],
      status: hasAlloy ? 'ready' : 'unavailable',
      description: 'Runs finite-scope formal assertions on relational state machines via org.alloytools.alloy.dist.jar.',
      invocation: {
        uiWorkspace: 'atlas',
        cli: 'npx tsx src/pipeline/cli.ts verify alloy',
        mcp: 'atlas_verify',
        http: 'POST /api/engine/verify/all',
      },
      tags: ['alloy', 'formal'],
    },
    {
      id: 'verifier:zen_jdm',
      label: 'GoRules Zen JDM Evaluator',
      kind: 'verifier',
      level: 'L1_constraints',
      audience: 'shared',
      intents: ['verify_invariants', 'execute_wbs'],
      status: 'ready',
      description: 'In-process native N-API decision table engine (@gorules/zen-engine) evaluating business rules.',
      invocation: {
        uiWorkspace: 'atlas',
        cli: 'npx tsx src/pipeline/cli.ts verify jdm',
        mcp: 'atlas_verify',
        http: 'POST /api/engine/verify/jdm',
      },
      tags: ['jdm', 'rules', 'bun'],
    },
    {
      id: 'verifier:pysd',
      label: 'PySD Layer-8 System Dynamics',
      kind: 'verifier',
      level: 'L1_constraints',
      audience: 'shared',
      intents: ['simulate_dynamics', 'verify_invariants'],
      status: hasPySd ? 'ready' : 'unavailable',
      description: 'Simulates stock-flow differential trajectories and validates coarse-graining error bounds.',
      invocation: {
        uiWorkspace: 'atlas',
        cli: 'npx tsx src/pipeline/cli.ts simulate',
        mcp: 'atlas_simulate',
        http: 'POST /api/engine/simulate',
      },
      tags: ['pysd', 'ode', 'dynamics'],
    },
    {
      id: 'verifier:oxigraph',
      label: 'Oxigraph Embedded SPARQL 1.1',
      kind: 'verifier',
      level: 'L0_ontology',
      audience: 'shared',
      intents: ['explore_map', 'verify_invariants'],
      status: 'ready',
      description: 'WASM RDF quad store synchronized live with SQLite mutations for SPARQL 1.1 queries.',
      invocation: {
        uiWorkspace: 'sparql',
        cli: 'npx tsx src/pipeline/cli.ts sparql "SELECT * WHERE { ?s ?p ?o } LIMIT 10"',
        mcp: 'atlas_sparql',
        http: 'POST /api/sparql',
      },
      tags: ['oxigraph', 'sparql', 'wasm'],
    },
  ];

  // Dynamically probe extracted code graph slices in .tmp/graph-output/
  const outDir = path.join(repoRoot, '.tmp', 'graph-output');
  const graphFiles = fs.existsSync(outDir)
    ? fs.readdirSync(outDir).filter((f) => f.startsWith('graph-') && f.endsWith('.json'))
    : [];

  entries.push({
    id: 'analyzer:code_graph_slices',
    label: 'Extracted Codebase Graph Index',
    kind: 'analyzer',
    level: 'L3_code_graph',
    audience: 'shared',
    intents: ['explore_map', 'ripple_risk'],
    status: graphFiles.length > 0 ? 'ready' : 'degraded',
    description:
      graphFiles.length > 0
        ? `Detected ${graphFiles.length} extracted code graph slice(s): ${graphFiles.join(', ')}.`
        : 'No .tmp/graph-output/graph-*.json snapshot found yet; run placid extract.',
    invocation: {
      uiWorkspace: 'architecture',
      cli: 'npx tsx src/pipeline/cli.ts extract --target full',
      mcp: 'graph_search_nodes',
    },
    metrics: { sliceCount: graphFiles.length },
    tags: ['scip', 'depcruise', 'treesitter'],
  });

  probeCache.set(repoRoot, { checkedAtMs: Date.now(), entries });
  return entries;
}

export function buildLiveSystemCatalog(opts: {
  repoRoot: string;
  store: MetaAtlasStore;
  propagator: ChangePropagator;
  packId: string;
  filter?: CatalogFilter;
  forceRefresh?: boolean;
}): SystemCatalogResponse {
  const { repoRoot, store, propagator, packId, filter = {}, forceRefresh = false } = opts;
  const availablePacks = listAvailablePacks(repoRoot);
  const manifest = store.getPackManifest(packId);
  const frontier = propagator.getAgentFrontier(packId);
  const receipts = store.listVerificationReceipts(packId, 20);
  const recentRaw = store.listChangeEventsSince(0, packId).slice(-12).reverse();
  const isCodePack = manifest?.pack_kind === 'codebase';

  const entries: CatalogEntry[] = [];

  // 1. Live Verifiers & Extracted Code Analyzers
  entries.push(...probeVerifierAndAnalyzerEntries(repoRoot, forceRefresh));

  // 2. Dynamic Domain / Codebase Packs
  for (const pid of availablePacks) {
    const pm = store.getPackManifest(pid);
    const holonCount = store.listHolons(pid).length;
    const workCount = store.listWorkNodes(pid).length;
    const edgeCount = store.listImpactEdges(pid).length;
    const staleCount = store.listStaleness(pid).length;
    const status: CatalogStatus = pid === packId ? 'active' : pm ? 'ready' : 'degraded';

    entries.push({
      id: `pack:${pid}`,
      label: pm?.title ?? pid,
      kind: 'pack',
      level: 'L0_ontology',
      audience: 'shared',
      intents: ['explore_map', 'execute_wbs', 'ripple_risk'],
      status,
      description: pm?.description ?? `Meta-Atlas ${pid} pack`,
      invocation: {
        uiWorkspace: 'atlas',
        cli: `npx tsx src/pipeline/cli.ts frontier --pack ${pid}`,
        http: `POST /api/engine/packs/${pid}/activate`,
      },
      metrics: {
        holons: holonCount,
        workItems: workCount,
        fasciaEdges: edgeCount,
        stale: staleCount,
      },
      tags: [pm?.pack_kind ?? 'domain', pid === packId ? 'active-pack' : 'pack'],
    });
  }

  // 3. Dynamically introspected Canvas Engines, Skins, and Arrangements (from canvas-core)
  for (const eng of ENGINE_CATALOG) {
    entries.push({
      id: `engine:${eng.id}`,
      label: `Canvas Engine · ${eng.label}`,
      kind: 'canvas_engine',
      level: 'L4_canvas',
      audience: 'human',
      intents: ['explore_map', 'author_link', 'ripple_risk'],
      status: 'ready',
      description: `Interactive graph renderer backed by headless @xyflow/system IR (${eng.badge}).`,
      invocation: { uiWorkspace: 'atlas' },
      tags: ['canvas-core', eng.id],
    });
  }

  for (const skin of Object.values(SKIN_CATALOG)) {
    entries.push({
      id: `skin:${skin.id}`,
      label: `Diagram Skin · ${skin.label}`,
      kind: 'canvas_skin',
      level: 'L4_canvas',
      audience: 'human',
      intents: ['explore_map', 'author_link'],
      status: 'ready',
      description: skin.description,
      invocation: { uiWorkspace: 'atlas' },
      tags: ['skin', skin.id],
    });
  }

  for (const arr of ARRANGEMENT_CATALOG) {
    entries.push({
      id: `arrangement:${arr.id}`,
      label: `Layout · ${arr.label}`,
      kind: 'arrangement',
      level: 'L4_canvas',
      audience: 'human',
      intents: ['explore_map'],
      status: 'ready',
      description: `Deterministic ELK graph layout mode (${arr.id}).`,
      invocation: { uiWorkspace: 'atlas' },
      tags: ['elk', arr.id],
    });
  }

  // 4. UI Workspaces (Audience: human / shared)
  for (const ws of UI_WORKSPACE_SPECS) {
    entries.push({
      id: `workspace:${ws.id}`,
      label: ws.label,
      kind: 'workspace',
      level: ws.level,
      audience: ws.audience,
      intents: ws.intents,
      status: ws.codePackOnly && !isCodePack ? 'degraded' : 'ready',
      description: ws.description,
      invocation: { uiWorkspace: ws.id },
      tags: ws.codePackOnly ? ['ui', 'code-pack-view'] : ['ui'],
    });
  }

  // 5. Shared Agent/Human Operations (CLI + MCP + HTTP from single declarative registry)
  for (const op of AGENT_OPERATION_SPECS) {
    entries.push({
      id: op.id,
      label: op.label,
      kind: op.mcp ? 'mcp_tool' : op.cli ? 'cli_command' : 'api_endpoint',
      level: op.level,
      audience: op.audience,
      intents: op.intents,
      status: 'ready',
      description: op.description,
      invocation: {
        cli: op.cli,
        mcp: op.mcp,
        http: op.http,
        uiWorkspace: op.uiWorkspace ?? (op.audience !== 'agent' ? 'atlas' : undefined),
      },
      tags: op.tags,
    });
  }

  const pulse: LiveActivityPulse = {
    packId,
    packTitle: manifest?.title ?? packId,
    readyCount: frontier.readyTasks.length,
    runningCount: frontier.runningTasks.length,
    awaitingHumanCount: frontier.awaitingHumanTasks.length,
    pausedCount: frontier.pausedTasks.length,
    completedCount: frontier.completedCount,
    totalWorkCount: frontier.totalCount,
    staleCount: frontier.staleTargets.length,
    receiptsPassed: receipts.filter((r) => r.passed).length,
    receiptsFailed: receipts.filter((r) => !r.passed).length,
    activeClaims: frontier.runningTasks.map((t) => ({
      nodeId: t.node_id,
      title: t.title,
      claimedBy: t.claimed_by ?? null,
    })),
    waitingGates: frontier.awaitingHumanTasks.map((t) => ({
      nodeId: t.node_id,
      title: t.title,
    })),
    recentEvents: recentRaw.map((e) => ({
      seqNum: e.seq_num,
      eventType: e.event_type,
      sourceId: e.source_id,
      summary: typeof e.payload?.summary === 'string' ? e.payload.summary : e.event_type,
      createdAtUtc: e.created_at_utc,
    })),
  };

  const summary = summarizeCatalogEntries(entries);
  const filtered = filterCatalogEntries(entries, filter);

  return {
    generatedAtUtc: new Date().toISOString(),
    activePackId: packId,
    availablePacks,
    ...summary,
    pulse,
    entries: filtered,
  };
}
