import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { describe, expect, it } from 'vitest';
import { AGENT_OPERATION_SPECS } from '../catalog.js';
import { auditOperationContracts, scanBunEngineRoutesAst, scanCliSubcommandsAst } from '../contractVerifier.js';
import { registerGraphTools } from '../mcp.js';
import { OPERATION_CONTRACTS } from '../operationContracts.js';
import { httpPlacidTransport, type PlacidTransport } from '../../viewer/transport.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

function collectMcpToolNames(enableMcpApp: boolean): Set<string> {
  const realServer = new McpServer({ name: 'contract-audit', version: '0.1.0' });
  const tools = new Set<string>();
  const spy = {
    registerTool: (name: string, config: unknown, cb: unknown) => {
      tools.add(name);
      return realServer.registerTool(name, config as never, cb as never);
    },
    registerResource: (name: string, uri: string, config: unknown, cb: unknown) =>
      realServer.registerResource(name, uri, config as never, cb as never),
  };
  registerGraphTools(spy as unknown as McpServer, REPO_ROOT, { enableMcpApp });
  return tools;
}

describe('Cross-Plane Single-Contract Structural Verification', () => {
  it('verifies every AST-discovered Bun route and CLI command matches OPERATION_CONTRACTS with zero unexplained omissions', () => {
    const audit = auditOperationContracts(REPO_ROOT);
    expect(audit.discoveredRoutes.length).toBeGreaterThanOrEqual(25);
    expect(audit.discoveredCliCommands.length).toBeGreaterThanOrEqual(20);
    expect(audit.issues).toEqual([]);

    const routesAst = scanBunEngineRoutesAst(REPO_ROOT).map((r) => r.routePath);
    const cliAst = new Set(scanCliSubcommandsAst(REPO_ROOT));
    for (const c of OPERATION_CONTRACTS) {
      if (c.routePath) {
        expect(routesAst).toContain(c.routePath);
      }
      if (c.cliCommand) {
        expect(cliAst.has(c.cliCommand)).toBe(true);
      }
    }
  });

  it('verifies live McpServer registrations, httpPlacidTransport keys, and System Catalog match OPERATION_CONTRACTS', () => {
    const stdTools = collectMcpToolNames(false);
    const appTools = collectMcpToolNames(true);
    const catalogIds = new Set(AGENT_OPERATION_SPECS.map((s) => s.id));

    for (const c of OPERATION_CONTRACTS) {
      expect(catalogIds.has(c.id)).toBe(true);

      if (c.mcp) {
        expect(stdTools.has(c.mcp)).toBe(true);
      }
      if (c.mcpAppTool) {
        expect(appTools.has(c.mcpAppTool)).toBe(true);
      }
      if (c.transportMethod) {
        const key: keyof PlacidTransport = c.transportMethod;
        expect(typeof httpPlacidTransport[key]).toBe('function');
      }
    }
  });
});
