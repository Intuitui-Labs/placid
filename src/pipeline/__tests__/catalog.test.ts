import { describe, expect, it } from 'vitest';
import {
  AGENT_OPERATION_SPECS,
  UI_WORKSPACE_SPECS,
  filterCatalogEntries,
  summarizeCatalogEntries,
  type CatalogEntry,
} from '../catalog.js';

describe('Dynamic System Catalog contracts and filters', () => {
  it('defines unique operation and workspace descriptors across levels and audiences', () => {
    const opIds = new Set(AGENT_OPERATION_SPECS.map((s) => s.id));
    expect(opIds.size).toBe(AGENT_OPERATION_SPECS.length);

    const wsIds = new Set(UI_WORKSPACE_SPECS.map((w) => w.id));
    expect(wsIds.size).toBe(UI_WORKSPACE_SPECS.length);

    expect(AGENT_OPERATION_SPECS.some((s) => s.audience === 'agent')).toBe(true);
    expect(AGENT_OPERATION_SPECS.some((s) => s.audience === 'shared')).toBe(true);
    expect(AGENT_OPERATION_SPECS.some((s) => s.audience === 'human')).toBe(true);

    for (const spec of AGENT_OPERATION_SPECS) {
      if (spec.cli) {
        expect(spec.cli).not.toMatch(/^(GET|POST|PATCH|DELETE)\s+/);
      }
      if (spec.audience !== 'agent') {
        expect(spec.uiWorkspace).toBeTruthy();
      }
    }

    for (const requiredId of [
      'op_verify',
      'op_simulate',
      'op_mermaid',
      'op_pack',
      'op_init_pack',
      'op_diff_pack',
      'op_flush_pack',
      'op_sync_diff',
      'op_unlink_edge',
      'op_human_decide',
      'op_sparql',
      'op_rdf_apply',
      'op_create_work_item',
      'op_extract_code',
      'op_graph_blast',
      'op_change_radar',
      'op_project_dashboard',
      'op_project_baseline',
      'op_project_change_request',
      'op_sdlc_context',
      'op_role_route',
      'op_verify_jdm',
      'op_watch_status',
    ]) {
      expect(opIds.has(requiredId)).toBe(true);
    }
  });

  it('filters and summarizes catalog entries cleanly by level, audience, intent, and search text', () => {
    const entries: CatalogEntry[] = AGENT_OPERATION_SPECS.map((op) => ({
      id: op.id,
      label: op.label,
      kind: op.mcp ? 'mcp_tool' : 'api_endpoint',
      level: op.level,
      audience: op.audience,
      intents: op.intents,
      status: 'ready',
      description: op.description,
      tags: op.tags,
    }));

    const sharedWbs = filterCatalogEntries(entries, {
      level: 'L2_execution',
      audience: 'shared',
      intent: 'execute_wbs',
    });
    expect(sharedWbs.map((e) => e.id)).toContain('op_frontier');
    expect(sharedWbs.map((e) => e.id)).toContain('op_claim');
    expect(sharedWbs.map((e) => e.id)).toContain('op_complete');

    const agentOnly = filterCatalogEntries(entries, {
      audience: 'agent',
    });
    expect(agentOnly.map((e) => e.id)).toContain('op_extract_code');

    const fasciaMatches = filterCatalogEntries(entries, { query: 'fascia' });
    expect(fasciaMatches.length).toBeGreaterThanOrEqual(2);

    const summary = summarizeCatalogEntries(entries);
    expect(summary.summaryByLevel.L2_execution).toBeGreaterThanOrEqual(4);
    expect(summary.summaryByAudience.shared).toBeGreaterThanOrEqual(4);
  });
});
