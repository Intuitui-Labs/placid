import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { auditOperationContracts, buildTsAstImportGraph } from './contractVerifier.js';

export type RadarVerdict =
  | 'UPDATE_REQUIRED'
  | 'LEGACY_DIVERGENCE'
  | 'REVERIFY_REQUIRED'
  | 'UNMAPPED'
  | 'NO_CHANGE_NEEDED';

export type RadarPlane =
  | 'ontology'
  | 'server_route'
  | 'transport'
  | 'mcp'
  | 'cli'
  | 'catalog'
  | 'ui'
  | 'python_engine'
  | 'pack'
  | 'code_graph'
  | 'docs'
  | 'tests'
  | 'core';

export interface ChangeRadarFinding {
  id: string;
  targetPath: string;
  plane: RadarPlane;
  verdict: RadarVerdict;
  whatHappened: string;
  recommendedAction: string;
  triggeredBy: string[];
}

export interface ChangeRadarReport {
  generatedAtUtc: string;
  repoRoot: string;
  changedFiles: string[];
  graphSnapshotStale: boolean;
  summaryByVerdict: Record<RadarVerdict, number>;
  findings: ChangeRadarFinding[];
}

const IGNORED_PREFIXES = [
  '.git/',
  'node_modules/',
  '.tmp/',
  'dist/',
  'dist-mcp/',
  '__pycache__/',
  'target/',
  '.venv/',
  'archive/',
];

function normRel(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isIgnored(rel: string): boolean {
  const n = normRel(rel);
  return IGNORED_PREFIXES.some((prefix) => n === prefix.slice(0, -1) || n.startsWith(prefix));
}

function readSafe(absPath: string): string {
  return fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : '';
}

function walkFiles(dirAbs: string, rootAbs: string, exts: string[]): string[] {
  if (!fs.existsSync(dirAbs)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, entry.name);
    const rel = normRel(path.relative(rootAbs, full));
    if (isIgnored(rel)) continue;
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, rootAbs, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(rel);
    }
  }
  return out;
}

function detectGitStatusSplit(repoRoot: string): { activeFiles: string[]; deletedFiles: string[] } {
  try {
    const out = execFileSync('git', ['status', '--porcelain', '-uall'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    const active = new Set<string>();
    const deleted = new Set<string>();
    for (const rawLine of out.split(/\r?\n/)) {
      if (rawLine.length < 4) continue;
      const xy = rawLine.slice(0, 2);
      let rawPath = rawLine.slice(3).trim();
      if (rawPath.includes(' -> ')) {
        rawPath = rawPath.split(' -> ').pop()!.trim();
      }
      rawPath = rawPath.replace(/^"|"$/g, '');
      const n = normRel(rawPath);
      if (!n || isIgnored(n) || n.endsWith('/')) continue;
      if (xy.includes('D')) {
        deleted.add(n);
      } else {
        active.add(n);
      }
    }
    return { activeFiles: Array.from(active).sort(), deletedFiles: Array.from(deleted).sort() };
  } catch {
    return { activeFiles: [], deletedFiles: [] };
  }
}

export function detectGitChangedFiles(repoRoot: string): string[] {
  return detectGitStatusSplit(repoRoot).activeFiles;
}

function classifyPlane(rel: string): RadarPlane {
  if (rel.includes('.test.') || rel.includes('__tests__') || /(?:^|\/)test_[^/]+\.py$/.test(rel)) return 'tests';
  if (rel.startsWith('ontology/packs/')) return 'pack';
  if (rel.startsWith('ontology/')) return 'ontology';
  if (rel.startsWith('src/server-bun/routes/') || rel.startsWith('server/')) return 'server_route';
  if (rel.includes('transport') || rel.includes('McpPlacidTransport')) return 'transport';
  if (rel.includes('mcp') || rel.includes('operationContracts')) return 'mcp';
  if (rel.includes('catalog')) return 'catalog';
  if (rel.startsWith('src/viewer/') || rel.startsWith('src/perspectives/') || rel.startsWith('src/mcp-app/')) return 'ui';
  if (rel.startsWith('services/engine-py/')) return 'python_engine';
  if (rel.startsWith('docs/') || rel === 'README.md') return 'docs';
  return 'core';
}

function addPythonImportsToGraph(
  repoRoot: string,
  pyFiles: readonly string[],
  importsOf: Map<string, Set<string>>,
  importersOf: Map<string, Set<string>>
): void {
  const pySet = new Set(pyFiles);
  for (const f of pyFiles) {
    if (!importsOf.has(f)) importsOf.set(f, new Set());
    if (!importersOf.has(f)) importersOf.set(f, new Set());
  }

  const pyRoot = 'services/engine-py';
  const fromImportRegex = /^(?:from|import)\s+([a-zA-Z0-9_.]+)/gm;
  for (const rel of pyFiles) {
    const content = readSafe(path.join(repoRoot, rel));
    const dir = path.posix.dirname(rel);
    for (const m of content.matchAll(fromImportRegex)) {
      const mod = m[1];
      if (!mod) continue;
      const modPath = mod.replace(/\./g, '/');
      const candidates = [
        `${dir}/${modPath}.py`,
        `${dir}/${modPath}/__init__.py`,
        `${pyRoot}/${modPath}.py`,
        `${pyRoot}/${modPath}/__init__.py`,
      ];
      const resolved = candidates.find((c) => pySet.has(c));
      if (resolved && resolved !== rel) {
        importsOf.get(rel)!.add(resolved);
        importersOf.get(resolved)!.add(rel);
      }
    }
  }
}

export function runChangeRadar(opts: {
  repoRoot: string;
  changedFiles?: string[];
}): ChangeRadarReport {
  const repoRoot = path.resolve(opts.repoRoot);
  const gitSplit = opts.changedFiles ? null : detectGitStatusSplit(repoRoot);
  const changedFiles = (opts.changedFiles ?? gitSplit!.activeFiles)
    .map(normRel)
    .filter((f) => Boolean(f) && !isIgnored(f) && !f.endsWith('/'));
  const deletedFiles = (gitSplit?.deletedFiles ?? []).filter((f) => Boolean(f) && !isIgnored(f));

  const findings: ChangeRadarFinding[] = [];
  const seenIds = new Set<string>();
  const addFinding = (f: ChangeRadarFinding) => {
    if (seenIds.has(f.id)) return;
    seenIds.add(f.id);
    findings.push(f);
  };

  // 1. Scan source files with TypeScript Compiler API AST + Python imports
  const tsFiles = [
    ...walkFiles(path.join(repoRoot, 'src'), repoRoot, ['.ts', '.tsx']),
    ...walkFiles(path.join(repoRoot, 'server'), repoRoot, ['.ts', '.tsx']),
  ];
  const pyFiles = walkFiles(path.join(repoRoot, 'services', 'engine-py'), repoRoot, ['.py']);
  const { importsOf, importersOf } = buildTsAstImportGraph(repoRoot, tsFiles);
  addPythonImportsToGraph(repoRoot, pyFiles, importsOf, importersOf);

  // Check L3 extracted graph freshness against modified src/ or services/ files
  const graphJsonPath = path.join(repoRoot, '.tmp', 'graph-output', 'graph-full.json');
  let graphSnapshotStale = false;
  if (fs.existsSync(graphJsonPath)) {
    const graphMtime = fs.statSync(graphJsonPath).mtimeMs;
    const newerSources = changedFiles.filter((f) => {
      if (!f.startsWith('src/') && !f.startsWith('services/')) return false;
      const abs = path.join(repoRoot, f);
      return fs.existsSync(abs) && fs.statSync(abs).mtimeMs > graphMtime + 1000;
    });
    if (newerSources.length > 0) {
      graphSnapshotStale = true;
      addFinding({
        id: 'code_graph:stale_snapshot',
        targetPath: '.tmp/graph-output/graph-full.json',
        plane: 'code_graph',
        verdict: 'REVERIFY_REQUIRED',
        whatHappened: `${newerSources.length} source file(s) changed after the last L3 code-graph extraction.`,
        recommendedAction: 'Run `pnpm run extract` (or `graph_extract`) so L3 CodeGraph and placid pack reflect current files.',
        triggeredBy: newerSources.slice(0, 6),
      });
    }
  }

  // 2. LinkML ontology -> compiled TypeScript & generated OWL/SHACL/JSON-Schema parity
  const ontDir = path.join(repoRoot, 'ontology');
  if (fs.existsSync(ontDir)) {
    const linkmlFiles = fs.readdirSync(ontDir).filter((f) => f.endsWith('.linkml.yaml'));
    for (const lf of linkmlFiles) {
      const relSrc = `ontology/${lf}`;
      const stem = lf.replace(/\.linkml\.yaml$/, '');
      const srcMtime = fs.statSync(path.join(ontDir, lf)).mtimeMs;

      const tsTargetRel =
        stem === 'code-graph' ? 'src/pipeline/generated/ontology.types.ts' : `src/pipeline/generated/${stem}.types.ts`;
      const tsAbs = path.join(repoRoot, tsTargetRel);

      const tsMissingOrStale = !fs.existsSync(tsAbs) || fs.statSync(tsAbs).mtimeMs + 1500 < srcMtime;
      if (tsMissingOrStale) {
        addFinding({
          id: `ontology:uncompiled:${stem}`,
          targetPath: tsTargetRel,
          plane: 'ontology',
          verdict: 'UPDATE_REQUIRED',
          whatHappened: `${relSrc} was modified or added after compiled ${tsTargetRel}.`,
          recommendedAction: 'Run `pnpm run ontology:compile` to regenerate OWL, SHACL, JSON Schema, and TS types.',
          triggeredBy: [relSrc],
        });
      } else if (changedFiles.includes(relSrc)) {
        addFinding({
          id: `ontology:compiled_clean:${stem}`,
          targetPath: tsTargetRel,
          plane: 'ontology',
          verdict: 'NO_CHANGE_NEEDED',
          whatHappened: `${relSrc} changed and compiled TypeScript outputs (${tsTargetRel}) are up to date.`,
          recommendedAction: 'No recompilation needed.',
          triggeredBy: [relSrc],
        });
      }
    }
  }

  // 3. Structural Cross-Plane Contract Audit (TS AST Bun routes & CLI dispatch vs OPERATION_CONTRACTS)
  if (fs.existsSync(path.join(repoRoot, 'src', 'server-bun', 'routes'))) {
    const audit = auditOperationContracts(repoRoot);
    for (const issue of audit.issues) {
      addFinding({
        id: issue.id,
        targetPath: issue.targetPath,
        plane: issue.plane,
        verdict: 'UPDATE_REQUIRED',
        whatHappened: issue.whatHappened,
        recommendedAction: issue.recommendedAction,
        triggeredBy: issue.triggeredBy,
      });
    }
  }

  // 4. Domain Pack <-> Policy & UI parity
  const packsDir = path.join(repoRoot, 'ontology', 'packs');
  if (fs.existsSync(packsDir)) {
    const packIds = fs
      .readdirSync(packsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(packsDir, d.name, `${d.name}.pack.yaml`)))
      .map((d) => d.name);

    const policyTxt = readSafe(path.join(repoRoot, 'graph-policy.config.json'));
    if (policyTxt) {
      const missingPolicyPacks = packIds.filter((pid) => !policyTxt.includes(`"${pid}"`));
      if (missingPolicyPacks.length > 0) {
        addFinding({
          id: 'parity:policy_packs',
          targetPath: 'graph-policy.config.json',
          plane: 'pack',
          verdict: 'UPDATE_REQUIRED',
          whatHappened: `Pack(s) on disk not listed in graph-policy.config.json domainPack.available: ${missingPolicyPacks.join(', ')}.`,
          recommendedAction: 'Add missing pack ID(s) to `domainPack.available` in `graph-policy.config.json`.',
          triggeredBy: missingPolicyPacks.map((p) => `ontology/packs/${p}/${p}.pack.yaml`),
        });
      }
    }

    const verifiersTabTxt = readSafe(path.join(repoRoot, 'src', 'viewer', 'renderers', 'meta-atlas', 'VerifiersTab.tsx'));
    const packsWithJdm = packIds.filter((pid) => {
      const yamlTxt = readSafe(path.join(packsDir, pid, `${pid}.pack.yaml`));
      return /\bjdm:\s*['"]?[^'"\s]+/.test(yamlTxt);
    });
    if (verifiersTabTxt.includes("packId === 'business-erp'") && packsWithJdm.some((p) => p !== 'business-erp')) {
      addFinding({
        id: 'parity:verifiers_tab_jdm_hardcode',
        targetPath: 'src/viewer/renderers/meta-atlas/VerifiersTab.tsx',
        plane: 'ui',
        verdict: 'UPDATE_REQUIRED',
        whatHappened: `VerifiersTab hardcodes \`packId === 'business-erp'\`, hiding live JDM evaluation for other JDM-enabled packs (${packsWithJdm.filter((p) => p !== 'business-erp').join(', ')}).`,
        recommendedAction: 'Gate the JDM evaluator on `Boolean(manifest?.verifiers?.jdm)` instead of `packId === "business-erp"`.',
        triggeredBy: packsWithJdm.map((p) => `ontology/packs/${p}/${p}.pack.yaml`),
      });
    }

    const viewerAppTxt = readSafe(path.join(repoRoot, 'src', 'viewer', 'App.tsx'));
    if (viewerAppTxt.includes("['business-erp', 'placid']") && packIds.includes('sdlc')) {
      addFinding({
        id: 'parity:viewer_app_pack_fallback',
        targetPath: 'src/viewer/App.tsx',
        plane: 'ui',
        verdict: 'UPDATE_REQUIRED',
        whatHappened: "App.tsx fallback availablePacks still lists ['business-erp', 'placid'] without 'sdlc'.",
        recommendedAction: "Include 'sdlc' in the initial availablePacks fallback state.",
        triggeredBy: ['ontology/packs/sdlc/sdlc.pack.yaml'],
      });
    }
  }

  // 5. Legacy regression guards (active services/engine-py must stay lean worker-only; Perspectives must stay wired to SDLC/Project)
  const pyModelsTxt = readSafe(path.join(repoRoot, 'services', 'engine-py', 'core', 'models.py'));
  if (pyModelsTxt.includes('StationName = Literal["pm", "ba", "architect", "ux", "runtime", "verified"]')) {
    addFinding({
      id: 'legacy:python_6station_model',
      targetPath: 'services/engine-py/core/models.py',
      plane: 'python_engine',
      verdict: 'LEGACY_DIVERGENCE',
      whatHappened: 'Active services/engine-py/ still contains legacy 6-station StationName model.',
      recommendedAction: 'Keep legacy FastAPI/LangGraph server archived under `archive/legacy-engine-py/`.',
      triggeredBy: ['services/engine-py/core/models.py'],
    });
  }

  const perspAppTxt = readSafe(path.join(repoRoot, 'src', 'perspectives', 'App.tsx'));
  if (
    perspAppTxt &&
    (!perspAppTxt.includes('/api/engine/sdlc-context') || !perspAppTxt.includes('/api/engine/project/dashboard'))
  ) {
    addFinding({
      id: 'legacy:perspectives_static_data',
      targetPath: 'src/perspectives/App.tsx',
      plane: 'ui',
      verdict: 'LEGACY_DIVERGENCE',
      whatHappened: 'Perspectives workspace is missing live `/api/engine/sdlc-context` or `/api/engine/project/dashboard` projections.',
      recommendedAction: 'Ensure `src/perspectives/App.tsx` projects 20-role SDLC context and PMBOK dashboard metrics.',
      triggeredBy: ['src/server-bun/routes/sdlcRoutes.ts', 'src/server-bun/routes/projectRoutes.ts'],
    });
  }

  // 5b. Archived/deleted files: surface only remaining import/path references in active code
  for (const del of deletedFiles) {
    const isNested = del.includes('/');
    const delNoExt = isNested ? del.replace(/\.(ts|tsx|js|jsx|mts|cts)$/, '') : del;
    const escapedFull = del.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedNoExt = delNoExt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refRegex = isNested
      ? new RegExp(`(?:^|['"\`/])(?:${escapedFull}|${escapedNoExt})(?:['"\`/?#]|$)`)
      : new RegExp(`(?:^|['"\`/])${escapedFull}(?:['"\`/?#]|$)`);

    const brokenRefs = tsFiles.filter((srcRel) => refRegex.test(readSafe(path.join(repoRoot, srcRel))));
    if (brokenRefs.length > 0) {
      addFinding({
        id: `deleted_ref:${del}`,
        targetPath: brokenRefs[0]!,
        plane: classifyPlane(brokenRefs[0]!),
        verdict: 'UPDATE_REQUIRED',
        whatHappened: `Archived/deleted file ${del} is still referenced by ${brokenRefs.join(', ')}.`,
        recommendedAction: 'Remove or migrate stale imports referencing the archived/deleted file.',
        triggeredBy: [del],
      });
    }
  }

  // 6. Bidirectional AST neighborhood & coverage triage for changed files
  const isTestFilePath = (p: string): boolean => classifyPlane(p) === 'tests';

  for (const rel of changedFiles) {
    const plane = classifyPlane(rel);
    if (plane === 'docs' || plane === 'tests' || plane === 'ontology' || plane === 'pack') {
      continue;
    }

    const callers = Array.from(importersOf.get(rel) ?? []);
    const callees = Array.from(importsOf.get(rel) ?? []);
    const testNeighbors = callers.filter(isTestFilePath);
    const nonTestCallers = callers.filter((c) => !isTestFilePath(c));

    if (callers.length === 0 && callees.length === 0) {
      addFinding({
        id: `unmapped:${rel}`,
        targetPath: rel,
        plane,
        verdict: 'UNMAPPED',
        whatHappened: `${rel} changed, but has no detected static importers, dependencies, or tests.`,
        recommendedAction: 'Link this file to an owner module/test or add an explicit bridge edge.',
        triggeredBy: [rel],
      });
    } else {
      addFinding({
        id: `reverify:${rel}`,
        targetPath: rel,
        plane,
        verdict: 'REVERIFY_REQUIRED',
        whatHappened: `${rel} changed (${nonTestCallers.length} importer(s), ${callees.length} import(s), ${testNeighbors.length} direct test file(s)).`,
        recommendedAction:
          testNeighbors.length > 0
            ? `Run tests (${testNeighbors.slice(0, 3).join(', ')}) and type/build checks.`
            : 'Run `pnpm run check-types` and verify entrypoint/test coverage.',
        triggeredBy: [rel],
      });
    }

    for (const caller of nonTestCallers.slice(0, 5)) {
      if (!changedFiles.includes(caller)) {
        addFinding({
          id: `neighbor_ok:${caller}`,
          targetPath: caller,
          plane: classifyPlane(caller),
          verdict: 'NO_CHANGE_NEEDED',
          whatHappened: `Imports changed module ${rel}; static interface remains compatible unless typecheck fails.`,
          recommendedAction: 'No direct edit required (verify via `pnpm run check-types`).',
          triggeredBy: [rel],
        });
      }
    }
  }

  const summaryByVerdict: Record<RadarVerdict, number> = {
    UPDATE_REQUIRED: 0,
    LEGACY_DIVERGENCE: 0,
    REVERIFY_REQUIRED: 0,
    UNMAPPED: 0,
    NO_CHANGE_NEEDED: 0,
  };
  for (const f of findings) {
    summaryByVerdict[f.verdict] += 1;
  }

  return {
    generatedAtUtc: new Date().toISOString(),
    repoRoot,
    changedFiles,
    graphSnapshotStale,
    summaryByVerdict,
    findings,
  };
}
