import fs from 'node:fs';
import path from 'node:path';
import Ajv2019 from 'ajv/dist/2019.js';
import { bootstrapCodebasePack } from './bootstrap.js';
import { runChangeRadar } from './changeRadar.js';
import { callSpineJson } from './spineClient.js';
import { AnalyzerSource, type CodeGraphDocument, type GraphEdge, type GraphLayer, type GraphNode } from './generated/ontology.types.js';
import { loadGraphPolicy, resolveTargetSlice } from './policy.js';
import { queryBlastRadius } from './query/impact.js';
import { runDependencyCruiserAdapter } from './adapters/depcruise.adapter.js';
import { runScipAdapter } from './adapters/scip.adapter.js';
import { runTreeSitterAdapter } from './adapters/treesitter.adapter.js';
import { runJoernAdapter } from './adapters/joern.adapter.js';
import { runCodeqlSarifAdapter } from './adapters/codeql.adapter.js';
import { enrichWithNvidiaAutoOntology } from './adapters/nvidiaAutoOntology.adapter.js';
import {
  buildInputProvenanceManifest,
  UnsupportedRepositoryInputError,
  writeProvenanceArtifact,
  type SnapshotProvenanceManifest,
} from './provenance.js';
import { persistWithBackend } from './storage/backends.js';

function findPackageRoot(): string {
  let cursor = import.meta.dirname;
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(cursor, 'ontology', 'code-graph.schema.json'))) {
      return cursor;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return path.resolve(import.meta.dirname, '..');
}

export async function runExtractionPipeline(opts: {
  repoRoot: string;
  targetId?: string;
  outDir?: string;
  runShacl?: boolean;
  rejectUnsupported?: boolean;
}): Promise<{
  doc: CodeGraphDocument;
  primaryArtifact: string;
  provenanceArtifact: string;
  provenance: SnapshotProvenanceManifest;
}> {
  const policy = loadGraphPolicy(opts.repoRoot);
  const target = resolveTargetSlice(policy, opts.targetId);
  const outDir = opts.outDir ?? path.join(opts.repoRoot, '.tmp', 'graph-output');

  const inputManifest = buildInputProvenanceManifest({
    repoRoot: opts.repoRoot,
    policy,
    target,
    outDir,
  });
  if ((opts.rejectUnsupported ?? true) && inputManifest.supportedStatus === 'unsupported') {
    throw new UnsupportedRepositoryInputError(inputManifest);
  }

  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();
  const analyzersUsed: AnalyzerSource[] = [];

  const merge = (nodes: GraphNode[], edges: GraphEdge[]) => {
    for (const n of nodes) {
      if (!nodeMap.has(n.id)) nodeMap.set(n.id, n);
    }
    for (const e of edges) {
      if (!edgeMap.has(e.id)) edgeMap.set(e.id, e);
    }
  };

  if (policy.analyzers.dependencyCruiser.enabled) {
    analyzersUsed.push(AnalyzerSource.dependency_cruiser);
    const dc = runDependencyCruiserAdapter({
      repoRoot: opts.repoRoot,
      targetPaths: target.paths,
      configPath: policy.analyzers.dependencyCruiser.config,
    });
    merge(dc.nodes, dc.edges);
  }

  if (policy.analyzers.scip.enabled && !target.skipScip) {
    try {
      const scipRes = runScipAdapter({
        repoRoot: opts.repoRoot,
        targetPaths: target.paths,
        tsconfigPath: target.tsconfig,
      });
      analyzersUsed.push(AnalyzerSource.scip);
      merge(scipRes.nodes, scipRes.edges);
    } catch (err) {
      console.warn(
        `[graph-pipeline] SCIP analyzer skipped (${err instanceof Error ? err.message.split('\n')[0] : String(err)})`
      );
    }
  }

  if (policy.analyzers.treeSitter.enabled) {
    const tsRes = await runTreeSitterAdapter({
      repoRoot: opts.repoRoot,
      targetPaths: target.paths,
    });
    if (tsRes.nodes.length > 0 || tsRes.edges.length > 0) {
      analyzersUsed.push(AnalyzerSource.tree_sitter);
      merge(tsRes.nodes, tsRes.edges);
    }
  }

  if (policy.analyzers.joern.enabled) {
    const joernRes = runJoernAdapter({
      exportJsonPath: path.join(opts.repoRoot, policy.analyzers.joern.cpgPath),
    });
    if (joernRes.nodes.length > 0 || joernRes.edges.length > 0) {
      analyzersUsed.push(AnalyzerSource.joern);
      merge(joernRes.nodes, joernRes.edges);
    }
  }

  if (policy.analyzers.codeql.enabled) {
    const codeqlRes = runCodeqlSarifAdapter({
      sarifPath: path.join(opts.repoRoot, policy.analyzers.codeql.dbPath),
    });
    if (codeqlRes.nodes.length > 0 || codeqlRes.edges.length > 0) {
      analyzersUsed.push(AnalyzerSource.codeql);
      merge(codeqlRes.nodes, codeqlRes.edges);
    }
  }

  let nodes = Array.from(nodeMap.values());
  let edges = Array.from(edgeMap.values());

  if (policy.ontology.nvidiaAutoOntology.enabled) {
    analyzersUsed.push(AnalyzerSource.nvidia_auto_ontology);
    const enriched = await enrichWithNvidiaAutoOntology({
      enabled: true,
      endpoint: policy.ontology.nvidiaAutoOntology.endpoint,
      nodes,
    });
    nodes = enriched.nodes;
    edges = [...edges, ...enriched.edges];
  }

  const doc: CodeGraphDocument = {
    schema_version: '1.0.0',
    generated_at: new Date().toISOString(),
    target_id: target.id,
    analyzers_used: analyzersUsed as unknown as CodeGraphDocument['analyzers_used'],
    nodes,
    edges,
  };

  const packageRoot = findPackageRoot();
  // Validate against LinkML-generated JSON Schema if present
  const schemaPath = path.join(packageRoot, 'ontology', 'code-graph.schema.json');
  if (fs.existsSync(schemaPath)) {
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8').replace(/^\uFEFF/, ''));
    const ajv = new Ajv2019({ allErrors: true, strict: false });
    const validate = ajv.compile(schema);
    if (!validate(doc)) {
      throw new Error(`LinkML JSON Schema validation failed: ${JSON.stringify(validate.errors, null, 2)}`);
    }
  }

  const consumerShacl = path.join(opts.repoRoot, policy.ontology.shaclConstraints);
  const shaclPath = fs.existsSync(consumerShacl)
    ? consumerShacl
    : path.join(packageRoot, 'ontology', 'constraints.shacl.ttl');
  const persisted = persistWithBackend({
    doc,
    outDir,
    backend: policy.storageBackend.active,
    shaclPath,
    runShacl: opts.runShacl,
  });

  const { provenancePath, manifest } = writeProvenanceArtifact({
    outDir,
    targetId: target.id,
    manifest: inputManifest,
    primaryArtifactPath: persisted.primaryArtifact,
  });

  return {
    doc,
    primaryArtifact: persisted.primaryArtifact,
    provenanceArtifact: provenancePath,
    provenance: manifest,
  };
}

function readFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

async function callSpine(pathname: string, init?: RequestInit): Promise<unknown> {
  return callSpineJson(pathname, init, { packageRoot: findPackageRoot() });
}

// CLI entrypoint
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('cli.ts')) {
  const args = process.argv.slice(2);
  const subcmd = args[0] && !args[0].startsWith('--') ? args[0] : 'extract';
  const packQuery = readFlag(args, '--pack') ? `pack=${encodeURIComponent(readFlag(args, '--pack')!)}` : '';
  const asJson = args.includes('--json');

  const run = async () => {
    if (subcmd === 'extract') {
      const targetId = readFlag(args, '--target');
      const repoArg = readFlag(args, '--repo');
      const repoRoot = repoArg
        ? path.resolve(repoArg)
        : path.resolve(process.env.GRAPH_TARGET_REPO ?? findPackageRoot());
      const { doc, primaryArtifact } = await runExtractionPipeline({ repoRoot, targetId });
      console.log(
        `[graph-pipeline] target=${doc.target_id} nodes=${doc.nodes?.length ?? 0} edges=${doc.edges?.length ?? 0} artifact=${primaryArtifact}`
      );
      return;
    }

    if (subcmd === 'frontier') {
      const role = readFlag(args, '--role');
      const q = [packQuery, role ? `role=${encodeURIComponent(role)}` : ''].filter(Boolean).join('&');
      const data = (await callSpine(`/api/engine/agent/frontier${q ? `?${q}` : ''}`)) as {
        packId: string;
        completedCount: number;
        totalCount: number;
        readyTasks: Array<{ nodeId: string; title: string; assignedRole: string; isCritical: boolean; totalFloatMs: number; fasciaRiskScore: number; constraints: string[] }>;
        runningTasks: Array<{ node_id: string; claimed_by?: string | null; title: string }>;
        awaitingHumanTasks: Array<{ node_id: string; title: string }>;
        staleTargets: Array<{ target_id: string; severity: string }>;
      };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(`[placid:${data.packId}] Progress ${data.completedCount}/${data.totalCount} | Stale=${data.staleTargets.length} | AwaitingHuman=${data.awaitingHumanTasks.length}`);
      for (const t of data.readyTasks) {
        console.log(`  READY  ${t.nodeId} (${t.assignedRole}${t.isCritical ? ', CRITICAL' : `, float=${Math.round(t.totalFloatMs / 3600000)}h`}, risk=${t.fasciaRiskScore}): ${t.title}`);
        if (t.constraints[0]) console.log(`         constraint: ${t.constraints[0]}`);
      }
      for (const r of data.runningTasks) {
        console.log(`  ACTIVE ${r.node_id} (claimed=${r.claimed_by ?? 'unknown'}): ${r.title}`);
      }
      for (const h of data.awaitingHumanTasks) {
        console.log(`  GATE   ${h.node_id}: ${h.title} (waiting human approval on canvas)`);
      }
      return;
    }

    if (subcmd === 'claim') {
      const nodeId = args[1];
      if (!nodeId) throw new Error('Usage: claim <nodeId> [--pack <id>] [--agent <name>]');
      const agentId = readFlag(args, '--agent') ?? 'agent-cli';
      const data = await callSpine(`/api/engine/agent/claim${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, agentId }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'complete') {
      const nodeId = args[1];
      if (!nodeId) throw new Error('Usage: complete <nodeId> --summary "..." [--pack <id>] [--agent <name>] [--no-verify]');
      const agentId = readFlag(args, '--agent') ?? 'agent-cli';
      const summary = readFlag(args, '--summary') ?? 'Completed via placid CLI';
      const runVerifiers = !args.includes('--no-verify');
      const data = await callSpine(`/api/engine/agent/complete${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, agentId, summary, runVerifiers }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'impact') {
      const entityId = args[1];
      if (!entityId) throw new Error('Usage: impact <entityId> [--hops 4] [--pack <id>]');
      const hops = readFlag(args, '--hops') ?? '4';
      const q = [packQuery, `id=${encodeURIComponent(entityId)}`, `hops=${encodeURIComponent(hops)}`].filter(Boolean).join('&');
      const data = await callSpine(`/api/engine/impact/explore?${q}`);
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'link') {
      const sourceId = args[1];
      const targetId = args[2];
      if (!sourceId || !targetId) throw new Error('Usage: link <sourceId> <targetId> [--type DEPENDS_ON] [--policy invalidate|recompute|warn]');
      const edgeType = readFlag(args, '--type') ?? 'DEPENDS_ON';
      const policy = (readFlag(args, '--policy') ?? 'invalidate') as 'invalidate' | 'recompute' | 'warn';
      const data = await callSpine(`/api/engine/edges${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ source_id: sourceId, target_id: targetId, edge_type: edgeType, propagation_policy: policy }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'unlink') {
      const edgeId = args[1];
      if (!edgeId) throw new Error('Usage: unlink <edgeId> [--pack <id>]');
      const q = [packQuery, `id=${encodeURIComponent(edgeId)}`].filter(Boolean).join('&');
      const data = await callSpine(`/api/engine/edges?${q}`, { method: 'DELETE' });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'decide') {
      const nodeId = args[1];
      const decision = args[2] as 'approve' | 'rework' | 'pause' | undefined;
      if (!nodeId || !decision || !['approve', 'rework', 'pause'].includes(decision)) {
        throw new Error('Usage: decide <nodeId> <approve|rework|pause> [--note "..."] [--pack <id>]');
      }
      const note = readFlag(args, '--note');
      const data = await callSpine(`/api/engine/human/decide${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ nodeId, decision, note }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'verify') {
      const which = args[1] && !args[1].startsWith('--') ? args[1] : 'all';
      const valid = new Set(['shacl', 'cue', 'alloy', 'jdm', 'pysd']);
      const verifiers = which === 'all' ? undefined : [which].filter((v) => valid.has(v));
      if (which !== 'all' && (!verifiers || verifiers.length === 0)) {
        throw new Error('Usage: verify [shacl|cue|alloy|jdm|pysd|all] [--pack <id>]');
      }
      const data = (await callSpine(`/api/engine/verify/all${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify(verifiers ? { verifiers } : {}),
      })) as { allPassed?: boolean; receipts?: Array<{ verifier: string; passed: boolean; summary: string }> };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(`[verify] allPassed=${Boolean(data.allPassed)}`);
      for (const r of data.receipts ?? []) {
        console.log(`  [${r.passed ? 'PASS' : 'FAIL'}] ${r.verifier}: ${r.summary}`);
      }
      return;
    }

    if (subcmd === 'simulate') {
      const leadRaw = readFlag(args, '--lead-time');
      const demandRaw = readFlag(args, '--demand');
      const params: Record<string, number> = {};
      if (leadRaw !== undefined) params.Supplier_Lead_Time = Number(leadRaw);
      if (demandRaw !== undefined) params.Demand_Rate = Number(demandRaw);
      const data = await callSpine(`/api/engine/simulate${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ params }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'sparql') {
      const query = args[1] && !args[1].startsWith('--') ? args[1] : readFlag(args, '--query');
      if (!query) throw new Error('Usage: sparql "<SELECT ...>" [--pack <id>] [--json]');
      const data = await callSpine(`/api/sparql${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ query }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'rdf-apply') {
      const entityId = args[1];
      const ttlFile = readFlag(args, '--file');
      const inlineTtl = readFlag(args, '--ttl');
      if (!entityId || (!ttlFile && !inlineTtl)) {
        throw new Error('Usage: rdf-apply <entityId> --file <path.ttl> [--pack <id>]');
      }
      const turtle = ttlFile ? fs.readFileSync(path.resolve(ttlFile), 'utf8') : inlineTtl!;
      const data = await callSpine(`/api/engine/rdf/apply${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ targetId: entityId, turtle }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'mermaid') {
      const skin = readFlag(args, '--skin') ?? 'workflow';
      const q = [packQuery, `skin=${encodeURIComponent(skin)}`].filter(Boolean).join('&');
      const data = (await callSpine(`/api/engine/mermaid?${q}`)) as { packId: string; skin: string; mermaid: string };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(data.mermaid);
      return;
    }

    if (subcmd === 'pack') {
      const targetPack = args[1] && !args[1].startsWith('--') ? args[1] : undefined;
      if (!targetPack) {
        const data = await callSpine('/api/engine/packs');
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      const reload = args.includes('--reload') ? '?reload=1' : '';
      const data = (await callSpine(`/api/engine/packs/${encodeURIComponent(targetPack)}/activate${reload}`, {
        method: 'POST',
      })) as { pack_id: string; holons?: unknown[]; work_items?: unknown[] };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(`[pack] Activated "${data.pack_id}" (holons=${data.holons?.length ?? 0}, work_items=${data.work_items?.length ?? 0})`);
      return;
    }

    if (subcmd === 'task') {
      const action = args[1];
      const title = args[2];
      if (action !== 'add' || !title) {
        throw new Error('Usage: task add "<title>" [--id <nodeId>] [--after <depId>] [--role <role>] [--hours <n>] [--pack <id>]');
      }
      const afterDep = readFlag(args, '--after');
      const role = readFlag(args, '--role') ?? 'architect';
      const hours = Number(readFlag(args, '--hours') ?? '1');
      const customId =
        readFlag(args, '--id') ??
        `wbs_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}_${Date.now().toString().slice(-4)}`;
      const data = await callSpine(`/api/engine/work-items${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({
          id: customId,
          title,
          assigned_role: role,
          duration_ms: Math.max(0, Math.round(hours * 3600000)),
          dependencies: afterDep ? [afterDep] : [],
        }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'radar' || subcmd === 'check-drift') {
      const repoArg = readFlag(args, '--repo');
      const repoRoot = repoArg ? path.resolve(repoArg) : path.resolve(process.env.GRAPH_TARGET_REPO ?? findPackageRoot());
      const filesRaw = readFlag(args, '--files');
      const changedFiles = filesRaw ? filesRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
      const report = runChangeRadar({ repoRoot, changedFiles });
      if (asJson) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(
          `[change-radar] changed=${report.changedFiles.length} graphStale=${report.graphSnapshotStale} | ` +
            `UPDATE_REQUIRED=${report.summaryByVerdict.UPDATE_REQUIRED} LEGACY=${report.summaryByVerdict.LEGACY_DIVERGENCE} ` +
            `REVERIFY=${report.summaryByVerdict.REVERIFY_REQUIRED} UNMAPPED=${report.summaryByVerdict.UNMAPPED} ` +
            `NO_CHANGE=${report.summaryByVerdict.NO_CHANGE_NEEDED}`
        );
        for (const f of report.findings) {
          console.log(`  [${f.verdict}|${f.plane}] ${f.targetPath}: ${f.whatHappened}`);
        }
      }
      if (args.includes('--strict') && report.summaryByVerdict.UPDATE_REQUIRED > 0) {
        process.exit(1);
      }
      return;
    }

    if (subcmd === 'blast') {
      const nodeId = args[1];
      if (!nodeId) throw new Error('Usage: blast <nodeId> [--target <id>] [--hops 2] [--repo <dir>]');
      const targetId = readFlag(args, '--target');
      const maxDepth = Math.max(1, Math.min(6, Number(readFlag(args, '--hops') ?? '2')));
      const repoArg = readFlag(args, '--repo');
      const repoRoot = repoArg ? path.resolve(repoArg) : path.resolve(process.env.GRAPH_TARGET_REPO ?? findPackageRoot());
      const policy = loadGraphPolicy(repoRoot);
      const id = targetId ?? policy.activeTarget;
      const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${id}.json`);
      if (!fs.existsSync(jsonPath)) {
        throw new Error(`No extracted graph at ${jsonPath}. Run placid extract first.`);
      }
      const doc = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as CodeGraphDocument;
      const layersRaw = readFlag(args, '--layers');
      const layers = layersRaw ? (layersRaw.split(',') as GraphLayer[]) : undefined;
      console.log(JSON.stringify(queryBlastRadius(doc, nodeId, { maxDepth, layers }), null, 2));
      return;
    }

    if (subcmd === 'init') {
      const packId = readFlag(args, '--pack') ?? (args[1] && !args[1].startsWith('--') ? args[1] : '');
      if (!packId) {
        throw new Error('Usage: init --pack <packId> [--repo <dir>] [--target full] [--extract] [--overwrite] [--activate]');
      }
      const repoArg = readFlag(args, '--repo');
      const targetRepoRoot = repoArg ? path.resolve(repoArg) : path.resolve(process.env.GRAPH_TARGET_REPO ?? findPackageRoot());
      const targetId = readFlag(args, '--target') ?? 'full';
      const overwrite = args.includes('--overwrite');
      const runExtract = args.includes('--extract');
      const activate = args.includes('--activate') || !args.includes('--offline');

      if (runExtract) {
        await runExtractionPipeline({ repoRoot: targetRepoRoot, targetId });
      }
      const res = bootstrapCodebasePack({
        packId,
        targetRepoRoot,
        packsOutputRoot: findPackageRoot(),
        targetId,
        overwrite,
      });

      let spineActivated = false;
      if (activate) {
        try {
          await callSpine(`/api/engine/packs/${encodeURIComponent(packId)}/activate?reload=1`, { method: 'POST' });
          spineActivated = true;
        } catch {
          spineActivated = false;
        }
      }
      console.log(
        JSON.stringify(
          {
            packId: res.packId,
            manifestPath: res.manifestPath,
            discoveredPackages: res.discoveredPackages,
            spineActivated,
          },
          null,
          2
        )
      );
      return;
    }

    if (subcmd === 'diff') {
      const targetPack = readFlag(args, '--pack') ?? (args[1] && !args[1].startsWith('--') ? args[1] : 'business-erp');
      const data = (await callSpine(`/api/engine/packs/${encodeURIComponent(targetPack)}/diff`)) as {
        changed: boolean;
        addedLines: number;
        removedLines: number;
        previewLines: string[];
      };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(`[diff:${targetPack}] changed=${data.changed} +${data.addedLines} -${data.removedLines}`);
      for (const l of data.previewLines) console.log(`  ${l}`);
      return;
    }

    if (subcmd === 'flush') {
      const targetPack = readFlag(args, '--pack') ?? (args[1] && !args[1].startsWith('--') ? args[1] : 'business-erp');
      const dryRun = args.includes('--dry-run');
      const writeTtl = args.includes('--ttl');
      const data = await callSpine(`/api/engine/packs/${encodeURIComponent(targetPack)}/flush`, {
        method: 'POST',
        body: JSON.stringify({ dryRun, writeTtl }),
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'sync-diff') {
      const data = await callSpine(`/api/engine/watch/sync-diff${packQuery ? `?${packQuery}` : ''}`, {
        method: 'POST',
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    if (subcmd === 'watch') {
      const mode = args[1];
      if (!mode || mode === 'status') {
        console.log(JSON.stringify(await callSpine('/api/engine/watch/status'), null, 2));
        return;
      }
      if (mode === 'on' || mode === 'off') {
        console.log(
          JSON.stringify(
            await callSpine('/api/engine/watch/toggle', {
              method: 'POST',
              body: JSON.stringify({ enabled: mode === 'on' }),
            }),
            null,
            2
          )
        );
        return;
      }
      throw new Error('Usage: watch [status|on|off]');
    }

    if (subcmd === 'catalog') {
      const level = readFlag(args, '--level');
      const audience = readFlag(args, '--audience');
      const intent = readFlag(args, '--intent');
      const q = readFlag(args, '--q');
      const refresh = args.includes('--refresh') ? 'refresh=1' : '';
      const qs = [
        packQuery,
        level ? `level=${encodeURIComponent(level)}` : '',
        audience ? `audience=${encodeURIComponent(audience)}` : '',
        intent ? `intent=${encodeURIComponent(intent)}` : '',
        q ? `q=${encodeURIComponent(q)}` : '',
        refresh,
      ]
        .filter(Boolean)
        .join('&');
      const data = (await callSpine(`/api/engine/catalog${qs ? `?${qs}` : ''}`)) as {
        activePackId: string;
        pulse: {
          readyCount: number;
          runningCount: number;
          awaitingHumanCount: number;
          staleCount: number;
          completedCount: number;
          totalWorkCount: number;
        };
        entries: Array<{
          id: string;
          label: string;
          level: string;
          audience: string;
          status: string;
          intents: string[];
          invocation?: { cli?: string; mcp?: string; http?: string };
        }>;
      };
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return;
      }
      console.log(
        `[catalog:${data.activePackId}] ${data.entries.length} matches | Done=${data.pulse.completedCount}/${data.pulse.totalWorkCount} Ready=${data.pulse.readyCount} Running=${data.pulse.runningCount} Gate=${data.pulse.awaitingHumanCount} Stale=${data.pulse.staleCount}`
      );
      for (const e of data.entries) {
        const invoke = e.invocation?.cli ?? e.invocation?.mcp ?? e.invocation?.http ?? '-';
        console.log(`  [${e.level}|${e.audience}|${e.status}] ${e.label} (${e.intents.join(',')}) -> ${invoke}`);
      }
      return;
    }

    throw new Error(
      `Unknown placid command "${subcmd}". Use: extract | radar | check-drift | frontier | claim | complete | decide | impact | link | unlink | task | verify | simulate | sparql | rdf-apply | mermaid | pack | init | diff | flush | sync-diff | watch | blast | catalog`
    );
  };

  run().catch((err) => {
    console.error('[placid] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
