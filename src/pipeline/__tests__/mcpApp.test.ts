import { McpServer } from '@modelcontextprotocol/server';
import { RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { registerGraphTools } from '../mcp.js';
import { PLACID_APP_RESOURCE_URI } from '../mcpAppExtension.js';

interface RecordedTool {
  name: string;
  config: {
    description?: string;
    _meta?: Record<string, unknown>;
  };
}

interface RecordedResource {
  name: string;
  uri: string;
  config: {
    mimeType?: string;
    _meta?: Record<string, unknown>;
  };
}

function captureRegistrations(enableMcpApp: boolean) {
  const realServer = new McpServer({ name: 'test-placid', version: '0.1.0' });
  const tools = new Map<string, RecordedTool>();
  const resources = new Map<string, RecordedResource>();

  const spyServer = {
    registerTool: (name: string, config: RecordedTool['config'], cb: unknown) => {
      tools.set(name, { name, config });
      return realServer.registerTool(name, config as never, cb as never);
    },
    registerResource: (name: string, uri: string, config: RecordedResource['config'], cb: unknown) => {
      resources.set(uri, { name, uri, config });
      return realServer.registerResource(name, uri, config as never, cb as never);
    },
  };

  registerGraphTools(spyServer as unknown as McpServer, path.resolve(import.meta.dirname, '..', '..', '..'), {
    enableMcpApp,
  });

  return { tools, resources };
}

describe('Decoupled Placid MCP Server & Optional MCP App Extension', () => {
  it('registers full host-agnostic standard MCP parity tools without UI when disabled', () => {
    const { tools, resources } = captureRegistrations(false);

    for (const toolName of [
      'graph_extract',
      'graph_blast_radius',
      'graph_search_nodes',
      'graph_layer_summary',
      'graph_validate_shacl',
      'atlas_get_frontier',
      'atlas_claim_task',
      'atlas_complete_task',
      'atlas_human_decide',
      'atlas_explore_fascia_impact',
      'atlas_link_entities',
      'atlas_unlink_entities',
      'atlas_create_work_item',
      'atlas_verify',
      'atlas_simulate',
      'atlas_sparql',
      'atlas_rdf_apply',
      'atlas_mermaid',
      'atlas_switch_pack',
      'atlas_init_pack',
      'atlas_diff_pack',
      'atlas_flush_pack',
      'atlas_sync_diff',
      'atlas_watch_control',
      'atlas_catalog',
    ]) {
      expect(tools.has(toolName)).toBe(true);
    }

    expect(tools.has('placid_open_atlas')).toBe(false);
    expect(tools.has('atlas_app_snapshot')).toBe(false);
    expect(resources.size).toBe(0);
    expect(tools.get('atlas_get_frontier')?.config._meta).toBeUndefined();
  });

  it('registers SEP-1865 MCP App ui:// resource, Antigravity entrypoints, and app-only visibility tools when enabled', () => {
    const { tools, resources } = captureRegistrations(true);

    const uiRes = resources.get(PLACID_APP_RESOURCE_URI);
    expect(uiRes).toBeDefined();
    expect(uiRes?.config.mimeType).toBe(RESOURCE_MIME_TYPE);

    const openAtlas = tools.get('placid_open_atlas');
    expect(openAtlas).toBeDefined();
    const openMeta = openAtlas?.config._meta as {
      ui?: { resourceUri?: string };
      'com.google.antigravity/ui'?: { entrypoints?: Array<{ type: string; title: string }> };
    };
    expect(openMeta?.ui?.resourceUri).toBe(PLACID_APP_RESOURCE_URI);
    expect(openMeta?.['com.google.antigravity/ui']?.entrypoints).toEqual([
      { type: 'aux_pane', title: 'Placid Meta-Atlas' },
      { type: 'global', title: 'Placid Workbench' },
    ]);

    for (const appOnlyTool of [
      'atlas_app_snapshot',
      'atlas_app_catalog',
      'atlas_app_packs',
      'atlas_app_shacl_shapes',
      'atlas_app_entity_ttl',
      'atlas_app_project_dashboard',
      'atlas_app_project_baseline',
      'atlas_app_project_cost',
      'atlas_app_project_change_request',
      'atlas_app_change_radar',
    ]) {
      const rec = tools.get(appOnlyTool);
      expect(rec).toBeDefined();
      const vis = (rec?.config._meta as { ui?: { visibility?: string[] } } | undefined)?.ui?.visibility;
      expect(vis).toEqual(['app']);
    }
  });
});
