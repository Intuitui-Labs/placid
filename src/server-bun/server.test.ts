import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'bun:test';
import { bootstrapCodebasePack } from '../pipeline/bootstrap.js';
import { createBunAtlasServer } from './server.js';
import { parseGitPorcelainPaths, triggerFasciaForChangedFiles } from './workspaceWatcher.js';

const REPO_ROOT = path.resolve(import.meta.dir, '..', '..');

describe('Bun Meta-Atlas Spine: Dual Packs, Propagation, Verifiers & Layer 8', () => {
  it('activates business-erp & placid packs and serves live Oxigraph SPARQL 1.1', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'business-erp' });

    const erpRes = await app.handleRequest(new Request('http://localhost/api/engine/atlas?pack=business-erp'));
    expect(erpRes.status).toBe(200);
    const erp = (await erpRes.json()) as { pack_id: string; holons: unknown[]; relators: unknown[]; cpm: { criticalPathIds: string[] } };
    expect(erp.pack_id).toBe('business-erp');
    expect(erp.holons.length).toBeGreaterThanOrEqual(7);
    expect(erp.relators.length).toBeGreaterThanOrEqual(2);
    expect(erp.cpm.criticalPathIds).toContain('wbs_supplier_replenish');

    const sparqlRes = await app.handleRequest(
      new Request(
        'http://localhost/api/sparql?pack=business-erp&query=' +
          encodeURIComponent(
            'PREFIX pmk: <https://w3id.org/polymath/meta-kernel#> SELECT ?id ?kind WHERE { ?s a pmk:Relator ; pmk:id ?id ; pmk:relator_kind ?kind }'
          )
      )
    );
    expect(sparqlRes.status).toBe(200);
    const sparql = (await sparqlRes.json()) as { results: { bindings: Array<{ id: { value: string }; kind: { value: string } }> } };
    expect(sparql.results.bindings.map((b) => b.id.value)).toContain('rel_order_fulfillment');

    // Switch to placid self-hosting pack (ingests real .tmp/graph-output/graph-full.json)
    const placidRes = await app.handleRequest(
      new Request('http://localhost/api/engine/packs/placid/activate', { method: 'POST' })
    );
    expect(placidRes.status).toBe(200);
    const placid = (await placidRes.json()) as {
      pack_id: string;
      holons: Array<{ id: string; rung_id: string }>;
      impact_edges: Array<{ id: string }>;
      cpm: { criticalPathIds: string[] };
    };
    expect(placid.pack_id).toBe('placid');
    expect(placid.cpm.criticalPathIds).toContain('wbs_ui_build');
    expect(placid.holons.some((h) => h.rung_id === 'file' && h.id === 'src/perspectives/types.ts')).toBe(true);
    expect(placid.impact_edges.length).toBeGreaterThan(20);
  });

  it('enforces RBAC + ETag, previews impact, propagates staleness, shifts CPM, and replays SSE events', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'business-erp' });
    const nodesRes = await app.handleRequest(new Request('http://localhost/api/engine/nodes?pack=business-erp'));
    const nodes = (await nodesRes.json()) as Array<{
      node_id: string;
      facets: Record<string, Record<string, unknown>>;
      facet_etags: Record<string, string>;
    }>;
    const target = nodes.find((n) => n.node_id === 'wbs_inventory_reserve')!;

    // 1. RBAC mismatch -> 403
    const rbacFail = await app.handleRequest(
      new Request('http://localhost/api/engine/nodes/wbs_inventory_reserve/facet/architect?pack=business-erp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor_role: 'pm',
          if_match_etag: target.facet_etags.architect,
          facet_data: target.facets.architect,
        }),
      })
    );
    expect(rbacFail.status).toBe(403);

    // 2. Stale ETag -> 409
    const etagFail = await app.handleRequest(
      new Request('http://localhost/api/engine/nodes/wbs_inventory_reserve/facet/pm?pack=business-erp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor_role: 'pm',
          if_match_etag: 'fnv1a64:0000000000000000',
          facet_data: target.facets.pm,
        }),
      })
    );
    expect(etagFail.status).toBe(409);

    // 3. Dry-run Impact Preview does NOT mutate staleness
    const previewRes = await app.handleRequest(
      new Request('http://localhost/api/engine/impact/preview?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceId: 'wbs_inventory_reserve',
          schedulePatch: { taskId: 'wbs_inventory_reserve', durationMs: 60000000 },
        }),
      })
    );
    const preview = (await previewRes.json()) as {
      impactPlan: { impacted: Array<{ targetId: string }> };
      scheduleDelta: { newlyCriticalIds: string[]; projectDeltaMs: number };
    };
    expect(preview.impactPlan.impacted.map((i) => i.targetId)).toEqual(['wbs_carrier_dispatch', 'wbs_invoice_settle']);
    expect(preview.scheduleDelta.newlyCriticalIds).toContain('wbs_inventory_reserve');
    expect(preview.scheduleDelta.projectDeltaMs).toBeGreaterThan(0);
    expect(app.store.listStaleness('business-erp')).toHaveLength(0);

    // 4. Commit mutation -> shifts CPM, marks downstream stale, records version & SSE event
    const patchRes = await app.handleRequest(
      new Request('http://localhost/api/engine/work-items/wbs_inventory_reserve?pack=business-erp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ duration_ms: 60000000 }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      cpm: { criticalPathIds: string[] };
      staleness: Array<{ target_id: string; status: string }>;
    };
    expect(patchBody.cpm.criticalPathIds).toContain('wbs_inventory_reserve');
    expect(patchBody.staleness.map((s) => s.target_id)).toContain('wbs_carrier_dispatch');
    expect(patchBody.staleness.map((s) => s.target_id)).toContain('wbs_invoice_settle');

    const events = app.store.listChangeEventsSince(0, 'business-erp');
    expect(events.some((e) => e.event_type === 'staleness_updated')).toBe(true);
    expect(app.store.listEntityVersions('business-erp', 'wbs_inventory_reserve').length).toBeGreaterThanOrEqual(2);
  });

  it('runs SHACL, CUE (including conflict detection), Alloy, GoRules JDM, and PySD coarse-graining', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'business-erp' });

    // Trigger staleness via atom edit, then reverify all stale
    await app.handleRequest(
      new Request('http://localhost/api/engine/atoms/atom_d_available_stock?pack=business-erp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruling_status: 'T' }),
      })
    );
    expect(app.store.listStaleness('business-erp').length).toBeGreaterThanOrEqual(2);

    const revRes = await app.handleRequest(
      new Request('http://localhost/api/engine/staleness/reverify?pack=business-erp', { method: 'POST' })
    );
    const rev = (await revRes.json()) as { allPassed: boolean; remainingStale: unknown[]; receipts: Array<{ verifier: string; passed: boolean }> };
    expect(rev.allPassed).toBe(true);
    expect(rev.remainingStale).toHaveLength(0);

    // Adversarial CUE check: overriding combined discount > 0.30 MUST fail CUE unification
    const badCueRes = await app.handleRequest(
      new Request('http://localhost/api/engine/verify/all?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verifiers: ['cue'],
          cueOverride: 'package erprules\nbadPromo: #DiscountPolicy & { promoDiscount: 0.25, loyaltyDiscount: 0.15, maxCombinedCap: 0.30 }',
        }),
      })
    );
    const badCue = (await badCueRes.json()) as { allPassed: boolean; receipts: Array<{ verifier: string; passed: boolean }> };
    expect(badCue.allPassed).toBe(false);
    expect(badCue.receipts[0]?.passed).toBe(false);

    // GoRules JDM reject check for >30% discount
    const jdmRes = await app.handleRequest(
      new Request('http://localhost/api/engine/verify/jdm?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_total_usd: 1000, combined_discount: 0.35, available_stock: 100, qty: 2 }),
      })
    );
    const jdm = (await jdmRes.json()) as { details: { result: { decision: string } } };
    expect(jdm.details.result.decision).toBe('reject');

    // PySD Layer 8 sensitivity check: longer lead time reduces final inventory
    const sim5 = (await (
      await app.handleRequest(
        new Request('http://localhost/api/engine/simulate?pack=business-erp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ params: { Supplier_Lead_Time: 5 } }),
        })
      )
    ).json()) as { passed: boolean; simulation: { finalValues: { Inventory_On_Hand: number } } };
    const sim12 = (await (
      await app.handleRequest(
        new Request('http://localhost/api/engine/simulate?pack=business-erp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ params: { Supplier_Lead_Time: 12 } }),
        })
      )
    ).json()) as { passed: boolean; simulation: { finalValues: { Inventory_On_Hand: number } } };
    expect(sim5.passed).toBe(true);
    expect(sim12.simulation.finalValues.Inventory_On_Hand).toBeLessThan(sim5.simulation.finalValues.Inventory_On_Hand);
  }, 60000);

  it('supports SHACL shapes, entity TTL serialization, and validated RDF round-trip propagation', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'business-erp' });

    const shaclRes = await app.handleRequest(new Request('http://localhost/api/ontology/shacl'));
    expect(shaclRes.status).toBe(200);
    const shaclText = await shaclRes.text();
    expect(shaclText).toContain('pmk:KnowledgeAtomShape');

    const entRes = await app.handleRequest(
      new Request('http://localhost/api/ontology/entity-ttl?pack=business-erp&id=atom_d_available_stock')
    );
    expect(entRes.status).toBe(200);
    const ent = (await entRes.json()) as { turtle: string; subjectUri: string; shapeUri: string };
    expect(ent.shapeUri).toContain('KnowledgeAtomShape');

    // Valid SHACL edit -> updates atom & propagates staleness
    const updatedTtl = ent.turtle.replace('ruling_status "R"', 'ruling_status "T"');
    const applyOk = await app.handleRequest(
      new Request('http://localhost/api/engine/rdf/apply?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: 'atom_d_available_stock', turtle: updatedTtl }),
      })
    );
    expect(applyOk.status).toBe(200);
    const applyBody = (await applyOk.json()) as { ok: boolean; staleness: Array<{ target_id: string }> };
    expect(applyBody.ok).toBe(true);
    expect(applyBody.staleness.some((s) => s.target_id === 'atom_p_non_negative_stock')).toBe(true);

    // Invalid SHACL edit (e.g. negative duration_ms on WorkItem) -> rejected 422
    const badWorkTtl = `
      @prefix pmk: <https://w3id.org/polymath/meta-kernel#> .
      pmk:work_wbs_inventory_reserve a pmk:WorkItem ;
        pmk:title "Bad Negative Duration" ;
        pmk:status "pending" ;
        pmk:duration_ms -500 .
    `;
    const applyBad = await app.handleRequest(
      new Request('http://localhost/api/engine/rdf/apply?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: 'wbs_inventory_reserve', turtle: badWorkTtl }),
      })
    );
    expect(applyBad.status).toBe(422);
  }, 30000);

  it('synthesizes bidirectional Fascia links and runs full Agent <-> Human co-execution lifecycle', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'business-erp' });

    // 1. Bidirectional Fascia impact exploration confirms upstream + downstream across layers
    const exploreRes = await app.handleRequest(
      new Request('http://localhost/api/engine/impact/explore?pack=business-erp&id=atom_d_available_stock&hops=4')
    );
    expect(exploreRes.status).toBe(200);
    const explored = (await exploreRes.json()) as {
      downstream: Array<{ targetId: string }>;
      riskScore: number;
      involvedEdgeIds: string[];
    };
    expect(explored.downstream.length).toBeGreaterThanOrEqual(2);
    expect(explored.riskScore).toBeGreaterThan(0);

    // 2. Complete the initially-running step (wbs_fraud_credit_gate) to unlock ready CPM frontier
    const frontInit = (await (
      await app.handleRequest(new Request('http://localhost/api/engine/agent/frontier?pack=business-erp'))
    ).json()) as {
      runningTasks: Array<{ node_id: string }>;
    };
    expect(frontInit.runningTasks.some((t) => t.node_id === 'wbs_fraud_credit_gate')).toBe(true);

    await app.handleRequest(
      new Request('http://localhost/api/engine/agent/complete?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId: 'wbs_fraud_credit_gate',
          agentId: 'test-agent',
          summary: 'Fraud gate verified',
          runVerifiers: false,
        }),
      })
    );

    const frontRes1 = await app.handleRequest(new Request('http://localhost/api/engine/agent/frontier?pack=business-erp'));
    const front1 = (await frontRes1.json()) as {
      readyTasks: Array<{ nodeId: string; ownerMode: string; gateMode: string }>;
    };
    expect(front1.readyTasks.length).toBeGreaterThan(0);
    const firstTask = front1.readyTasks[0]!;

    const claimRes = await app.handleRequest(
      new Request('http://localhost/api/engine/agent/claim?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: firstTask.nodeId, agentId: 'test-agent' }),
      })
    );
    expect(claimRes.status).toBe(200);

    // Force human_approval gate on the task to verify Human <-> Agent handoff
    await app.handleRequest(
      new Request(`http://localhost/api/engine/work-items/${firstTask.nodeId}?pack=business-erp`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gate_mode: 'human_approval' }),
      })
    );

    const compRes = await app.handleRequest(
      new Request('http://localhost/api/engine/agent/complete?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: firstTask.nodeId, agentId: 'test-agent', summary: 'Implemented step', runVerifiers: false }),
      })
    );
    const compBody = (await compRes.json()) as { node: { status: string } };
    expect(compBody.node.status).toBe('awaiting_human');

    // 3. Human approves on canvas + adds a downstream task + wires a typed link -> immediately visible in frontier
    const decideRes = await app.handleRequest(
      new Request('http://localhost/api/engine/human/decide?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: firstTask.nodeId, decision: 'approve', note: 'LGTM' }),
      })
    );
    expect(decideRes.status).toBe(200);
    const decideBody = (await decideRes.json()) as { node: { status: string } };
    expect(decideBody.node.status).toBe('completed');

    const createRes = await app.handleRequest(
      new Request('http://localhost/api/engine/work-items?pack=business-erp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'wbs_human_injected',
          title: 'Audit Inventory Tax Rules',
          assigned_role: 'architect',
          duration_ms: 1800000,
          dependencies: [firstTask.nodeId],
        }),
      })
    );
    expect(createRes.status).toBe(201);

    const frontRes2 = await app.handleRequest(new Request('http://localhost/api/engine/agent/frontier?pack=business-erp'));
    const front2 = (await frontRes2.json()) as { readyTasks: Array<{ nodeId: string }> };
    expect(front2.readyTasks.some((t) => t.nodeId === 'wbs_human_injected')).toBe(true);

    // 4. Dynamic System Catalog reflects live packs, runtime probes, agent/human/shared slices & pulse
    const catRes = await app.handleRequest(new Request('http://localhost/api/engine/catalog?pack=business-erp'));
    expect(catRes.status).toBe(200);
    const cat = (await catRes.json()) as {
      activePackId: string;
      pulse: { readyCount: number; completedCount: number };
      entries: Array<{ id: string; status: string; level: string; audience: string }>;
    };
    expect(cat.activePackId).toBe('business-erp');
    expect(cat.pulse.readyCount).toBeGreaterThanOrEqual(2);
    expect(cat.entries.some((e) => e.id === 'verifier:zen_jdm' && e.status === 'ready')).toBe(true);
    expect(cat.entries.some((e) => e.id === 'pack:business-erp' && e.status === 'active')).toBe(true);
    expect(cat.entries.some((e) => e.id === 'engine:solid')).toBe(true);

    const sharedCatRes = await app.handleRequest(
      new Request('http://localhost/api/engine/catalog?pack=business-erp&audience=shared&intent=execute_wbs')
    );
    const sharedCat = (await sharedCatRes.json()) as { entries: Array<{ id: string; audience: string }> };
    expect(sharedCat.entries.length).toBeGreaterThanOrEqual(3);
    expect(sharedCat.entries.every((e) => e.audience === 'shared')).toBe(true);

    const agentCatRes = await app.handleRequest(
      new Request('http://localhost/api/engine/catalog?pack=business-erp&audience=agent')
    );
    const agentCat = (await agentCatRes.json()) as { entries: Array<{ id: string; audience: string }> };
    expect(agentCat.entries.length).toBeGreaterThanOrEqual(1);
    expect(agentCat.entries.every((e) => e.audience === 'agent')).toBe(true);

    const mermaidRes = await app.handleRequest(
      new Request('http://localhost/api/engine/mermaid?pack=business-erp&skin=workflow')
    );
    expect(mermaidRes.status).toBe(200);
    const mermaidJson = (await mermaidRes.json()) as { packId: string; skin: string; mermaid: string };
    expect(mermaidJson.mermaid).toContain('flowchart');
  }, 30000);

  it('bootstraps any repo pack, diffs & flushes YAML cleanly without noise, and propagates workspace diff staleness', async () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-flush-watch-'));
    try {
      fs.mkdirSync(path.join(tmpRepo, 'packages', 'billing'), { recursive: true });
      fs.mkdirSync(path.join(tmpRepo, 'apps', 'api'), { recursive: true });
      fs.mkdirSync(path.join(tmpRepo, '.tmp', 'graph-output'), { recursive: true });
      fs.writeFileSync(path.join(tmpRepo, 'package.json'), JSON.stringify({ name: '@acme/suite' }), 'utf8');

      fs.writeFileSync(
        path.join(tmpRepo, '.tmp', 'graph-output', 'graph-full.json'),
        JSON.stringify({
          nodes: [
            { id: 'packages/billing/calc.ts', label: 'calc.ts', kind: 'file', path: 'packages/billing/calc.ts' },
            { id: 'apps/api/handler.ts', label: 'handler.ts', kind: 'file', path: 'apps/api/handler.ts' },
          ],
          edges: [
            {
              id: 'e1',
              from: 'apps/api/handler.ts',
              to: 'packages/billing/calc.ts',
              relation: 'REFERENCES',
              layer: 'l2_dependencies',
            },
          ],
        }),
        'utf8'
      );

      bootstrapCodebasePack({
        packId: 'acme-suite',
        targetRepoRoot: tmpRepo,
        targetId: 'full',
      });

      const app = createBunAtlasServer({ repoRoot: tmpRepo, dbPath: ':memory:', initialPackId: 'acme-suite' });

      // Dynamic generic codebase enrichment must have loaded real files & edges cleanly
      const atlasRes = await app.handleRequest(new Request('http://localhost/api/engine/atlas?pack=acme-suite'));
      expect(atlasRes.status).toBe(200);
      const atlas = (await atlasRes.json()) as {
        holons: Array<{ id: string; rung_id: string }>;
        work_items: Array<{ node_id: string }>;
      };
      expect(atlas.holons.some((h) => h.id === 'packages/billing/calc.ts' && h.rung_id === 'file')).toBe(true);
      expect(atlas.holons.some((h) => h.id === 'apps/api/handler.ts' && h.rung_id === 'file')).toBe(true);

      // Mutate work items + explicit user Fascia edge, then diff & flush
      const addTaskRes = await app.handleRequest(
        new Request('http://localhost/api/engine/work-items?pack=acme-suite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: 'wbs_billing_audit',
            title: 'Audit Billing Precision',
            dependencies: ['wbs_acme-suite_extract'],
          }),
        })
      );
      expect(addTaskRes.status).toBe(201);

      const linkRes = await app.handleRequest(
        new Request('http://localhost/api/engine/edges?pack=acme-suite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: 'user:billing->audit',
            source_id: 'pkg_packages_billing',
            target_id: 'wbs_billing_audit',
            edge_type: 'GOVERNS',
            propagation_policy: 'invalidate',
          }),
        })
      );
      expect(linkRes.status).toBe(201);

      const diffRes = await app.handleRequest(new Request('http://localhost/api/engine/packs/acme-suite/diff'));
      expect(diffRes.status).toBe(200);
      const diffJson = (await diffRes.json()) as { changed: boolean; candidateYaml: string };
      expect(diffJson.changed).toBe(true);
      expect(diffJson.candidateYaml).toContain('wbs_billing_audit');
      expect(diffJson.candidateYaml).toContain('user:billing->audit');
      expect(diffJson.candidateYaml).not.toContain('fascia:part:');
      expect(diffJson.candidateYaml).not.toContain('packages/billing/calc.ts');

      const flushRes = await app.handleRequest(
        new Request('http://localhost/api/engine/packs/acme-suite/flush', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ writeTtl: true }),
        })
      );
      expect(flushRes.status).toBe(200);
      const flushJson = (await flushRes.json()) as { ok: boolean; ttlPath?: string };
      expect(flushJson.ok).toBe(true);
      expect(flushJson.ttlPath && fs.existsSync(flushJson.ttlPath)).toBe(true);

      // Reload from disk YAML cleanly and verify authored task survived
      const reloadRes = await app.handleRequest(
        new Request('http://localhost/api/engine/packs/acme-suite/activate?reload=1', { method: 'POST' })
      );
      expect(reloadRes.status).toBe(200);
      const reloaded = (await reloadRes.json()) as { work_items: Array<{ node_id: string }> };
      expect(reloaded.work_items.some((w) => w.node_id === 'wbs_billing_audit')).toBe(true);

      // Clear staleness then verify workspace file change propagation via downstream reference edge
      await app.handleRequest(new Request('http://localhost/api/engine/staleness/reverify?pack=acme-suite', { method: 'POST' }));
      const dirtyPaths = parseGitPorcelainPaths(' M packages/billing/calc.ts\n?? apps/api/new.ts\n');
      expect(dirtyPaths).toEqual(['packages/billing/calc.ts', 'apps/api/new.ts']);

      const watchRes = triggerFasciaForChangedFiles(app.store, app.propagator, 'acme-suite', dirtyPaths, 'test_watch');
      expect(watchRes.matchedEntityIds).toContain('packages/billing/calc.ts');
      const staleIds = app.store.listStaleness('acme-suite').map((s) => s.target_id);
      expect(staleIds).toContain('apps/api/handler.ts');
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });

  it('serves unified single-server CodeGraph routes, canonical path guards, codePacks, and static dist/', async () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-unified-srv-'));
    try {
      fs.mkdirSync(path.join(tmpRepo, 'src'), { recursive: true });
      fs.mkdirSync(path.join(tmpRepo, 'dist'), { recursive: true });
      fs.writeFileSync(path.join(tmpRepo, 'src', 'hello.ts'), 'export const msg = "unified";\n', 'utf8');
      fs.writeFileSync(path.join(tmpRepo, 'dist', 'index.html'), '<html><body>Placid Single Server</body></html>', 'utf8');

      bootstrapCodebasePack({ packId: 'acme-unified', targetRepoRoot: tmpRepo });

      const app = createBunAtlasServer({
        repoRoot: tmpRepo,
        dbPath: ':memory:',
        initialPackId: 'acme-unified',
        readOnly: true,
        distDir: path.join(tmpRepo, 'dist'),
      });

      const healthRes = await app.handleRequest(new Request('http://localhost/api/engine/health'));
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { ok: boolean; singleServer: boolean; readOnly: boolean };
      expect(health.singleServer).toBe(true);
      expect(health.readOnly).toBe(true);

      const packsRes = await app.handleRequest(new Request('http://localhost/api/engine/packs'));
      const packs = (await packsRes.json()) as { codePacks: string[] };
      expect(packs.codePacks).toContain('acme-unified');

      const rtRes = await app.handleRequest(new Request('http://localhost/api/runtime'));
      expect(rtRes.status).toBe(200);
      expect(((await rtRes.json()) as { readOnly: boolean }).readOnly).toBe(true);

      const getFile = await app.handleRequest(new Request('http://localhost/api/file?path=src/hello.ts'));
      expect(getFile.status).toBe(200);
      expect(((await getFile.json()) as { content: string }).content).toContain('"unified"');

      const putDenied = await app.handleRequest(
        new Request('http://localhost/api/file?path=src/hello.ts', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: 'blocked' }),
        })
      );
      expect(putDenied.status).toBe(403);

      const traversalDenied = await app.handleRequest(new Request('http://localhost/api/file?path=../outside.txt'));
      expect(traversalDenied.status).toBe(403);

      const htmlRes = await app.handleRequest(new Request('http://localhost/'));
      expect(htmlRes.status).toBe(200);
      expect(await htmlRes.text()).toContain('Placid Single Server');
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });

  it('activates sdlc pack, passes SHACL/CUE/Alloy/JDM verifiers, routes roles, and serves sdlc-context projections', async () => {
    const app = createBunAtlasServer({ repoRoot: REPO_ROOT, dbPath: ':memory:', initialPackId: 'sdlc' });

    const atlasRes = await app.handleRequest(new Request('http://localhost/api/engine/atlas?pack=sdlc'));
    expect(atlasRes.status).toBe(200);
    const atlas = (await atlasRes.json()) as {
      pack_id: string;
      holons: Array<{ id: string; rung_id: string }>;
      relators: Array<{ id: string }>;
      atoms: Array<{ id: string }>;
    };
    expect(atlas.pack_id).toBe('sdlc');
    expect(atlas.holons.some((h) => h.id === 'auth_independent_verifier')).toBe(true);
    expect(atlas.relators.some((r) => r.id === 'rel_independent_verification')).toBe(true);
    expect(atlas.atoms.some((a) => a.id === 'atom_p_no_self_certification')).toBe(true);

    // SPARQL check on sdlc ontology categories emitted to Oxigraph
    const sparqlRes = await app.handleRequest(
      new Request(
        'http://localhost/api/sparql?pack=sdlc&query=' +
          encodeURIComponent(
            'PREFIX pmk: <https://w3id.org/polymath/meta-kernel#> SELECT ?id ?cat WHERE { ?s a pmk:Holon ; pmk:id ?id ; pmk:rung_id "capability_slot" ; pmk:category ?cat }'
          )
      )
    );
    expect(sparqlRes.status).toBe(200);
    const sparql = (await sparqlRes.json()) as { results: { bindings: Array<{ id: { value: string }; cat: { value: string } }> } };
    expect(sparql.results.bindings.some((b) => b.id.value === 'cap_shacl_verify' && b.cat.value === 'core')).toBe(true);

    // Run all formal verifiers on sdlc pack (shacl + cue + alloy + jdm)
    const verifyRes = await app.handleRequest(
      new Request('http://localhost/api/engine/verify/all?pack=sdlc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verifiers: ['shacl', 'cue', 'alloy', 'jdm'] }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as {
      allPassed: boolean;
      receipts: Array<{ verifier: string; passed: boolean; summary: string }>;
    };
    expect(verifyBody.receipts.length).toBe(4);
    expect(verifyBody.allPassed).toBe(true);

    // Adversarial CUE check: > 5 core capability slots MUST fail CUE unification
    const badCueRes = await app.handleRequest(
      new Request('http://localhost/api/engine/verify/all?pack=sdlc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verifiers: ['cue'],
          cueOverride: 'package sdlcrules\nbadRole: #SdlcGovernancePolicy & { maxCoreCapabilitySlots: 8, maxReworkHops: 2, forbidSelfCertification: true, requireCleanSnapshotQa: true, requireProvenanceSha256: true }',
        }),
      })
    );
    const badCue = (await badCueRes.json()) as { allPassed: boolean };
    expect(badCue.allPassed).toBe(false);

    // Dynamic role composition via GoRules JDM (/api/engine/role-route)
    const docsRouteRes = await app.handleRequest(
      new Request('http://localhost/api/engine/role-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ change_kind: 'docs_only', blast_radius: 2, touches_auth_or_schema: false, severity: 'low' }),
      })
    );
    expect(docsRouteRes.status).toBe(200);
    const docsRoute = (await docsRouteRes.json()) as { decision: { activated_roles: string[]; require_independent_qa: boolean } };
    expect(docsRoute.decision.activated_roles).toEqual(['tech_writer']);
    expect(docsRoute.decision.require_independent_qa).toBe(false);

    const authRouteRes = await app.handleRequest(
      new Request('http://localhost/api/engine/role-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ change_kind: 'feature', blast_radius: 10, touches_auth_or_schema: true, severity: 'high' }),
      })
    );
    const authRoute = (await authRouteRes.json()) as { decision: { activated_roles: string[]; require_hitl_gate: boolean } };
    expect(authRoute.decision.activated_roles).toContain('sec_eng');
    expect(authRoute.decision.activated_roles).toContain('dba');
    expect(authRoute.decision.require_hitl_gate).toBe(true);

    // Role projection endpoint (/api/engine/sdlc-context)
    const allCtxRes = await app.handleRequest(new Request('http://localhost/api/engine/sdlc-context?pack=sdlc'));
    expect(allCtxRes.status).toBe(200);
    const allCtx = (await allCtxRes.json()) as { roles: Array<{ role_id: string }> };
    expect(allCtx.roles.length).toBe(20);

    const devCtxRes = await app.handleRequest(new Request('http://localhost/api/engine/sdlc-context?pack=sdlc&role=backend_dev'));
    expect(devCtxRes.status).toBe(200);
    const devCtx = (await devCtxRes.json()) as {
      profile: { core_capability_slots: string[]; forbidden_mutations: string[] };
      coreCapabilities: Array<{ id: string }>;
    };
    expect(devCtx.profile.core_capability_slots.length).toBeLessThanOrEqual(5);
    expect(devCtx.profile.forbidden_mutations).toContain('verification_evidence');
    expect(devCtx.coreCapabilities.length).toBe(devCtx.profile.core_capability_slots.length);

    // Layer 2 Project Management Dashboard, Baseline Freeze, Cost & Change Request CCB
    const dashRes = await app.handleRequest(new Request('http://localhost/api/engine/project/dashboard?pack=sdlc'));
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as {
      projectEnvelope: { budget_at_completion_usd: number } | null;
      evm: { bacUsd: number; evUsd: number; acUsd: number; cpi: number; spi: number };
      pert: { p50DurationMs: number; p80DurationMs: number; p90DurationMs: number };
      gantt: Array<{ id: string }>;
      raid: Array<{ category: string }>;
      raci: Array<{ workItemId: string }>;
      rtm: Array<{ requirementId: string }>;
    };
    expect(dash.projectEnvelope?.budget_at_completion_usd).toBe(12000);
    expect(dash.evm.bacUsd).toBe(12000);
    expect(dash.evm.evUsd).toBe(2500);
    expect(dash.pert.p90DurationMs).toBeGreaterThan(dash.pert.p50DurationMs);
    expect(dash.gantt.length).toBe(8);
    expect(dash.raid.some((r) => r.category === 'assumption')).toBe(true);
    expect(dash.raci.length).toBe(8);
    expect(dash.rtm.length).toBeGreaterThan(0);

    const baseRes = await app.handleRequest(
      new Request('http://localhost/api/engine/project/baseline?pack=sdlc', { method: 'POST' })
    );
    expect(baseRes.status).toBe(200);
    const baseJson = (await baseRes.json()) as { baseline: { baseline_id: string; baseline_bac_usd: number } };
    expect(baseJson.baseline.baseline_bac_usd).toBe(12000);

    const crRes = await app.handleRequest(
      new Request('http://localhost/api/engine/project/change-request?pack=sdlc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'propose',
          title: 'Extend worktree implementation by +1h',
          reason: 'Add extra security boundary coverage',
          requestedByRole: 'architect',
          targetNodeId: 'wbs_impl_worktree',
          proposedDurationMs: 7200000,
          costDeltaUsd: 800,
        }),
      })
    );
    expect(crRes.status).toBe(200);
    const crJson = (await crRes.json()) as { changeRequest: { cr_id: string; schedule_delta_ms: number; status: string } };
    expect(crJson.changeRequest.status).toBe('under_review');
    expect(crJson.changeRequest.schedule_delta_ms).toBe(3600000);

    const approveCrRes = await app.handleRequest(
      new Request('http://localhost/api/engine/project/change-request?pack=sdlc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          crId: crJson.changeRequest.cr_id,
          note: 'Approved by CCB',
        }),
      })
    );
    expect(approveCrRes.status).toBe(200);
    const approveCr = (await approveCrRes.json()) as { changeRequest: { status: string } };
    expect(approveCr.changeRequest.status).toBe('approved');

    // Whole-System Change Radar endpoint
    const radarRes = await app.handleRequest(new Request('http://localhost/api/engine/change-radar'));
    expect(radarRes.status).toBe(200);
    const radar = (await radarRes.json()) as {
      summaryByVerdict: { UPDATE_REQUIRED: number; LEGACY_DIVERGENCE: number; REVERIFY_REQUIRED: number };
      findings: Array<{ id: string; targetPath: string; verdict: string }>;
    };
    expect(radar.summaryByVerdict.UPDATE_REQUIRED).toBe(0);
    expect(radar.summaryByVerdict.LEGACY_DIVERGENCE).toBe(0);
    expect(radar.findings.some((f) => f.id === 'contract:unregistered_bun_routes')).toBe(false);
    expect(radar.findings.some((f) => f.id === 'parity:verifiers_tab_jdm_hardcode')).toBe(false);
  });
});
