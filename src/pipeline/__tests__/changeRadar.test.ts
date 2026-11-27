import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runChangeRadar } from '../changeRadar.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

describe('Whole-System Change Radar & Cross-Plane Triage', () => {
  it('detects uncompiled LinkML schemas, route/catalog parity gaps, unmapped files, and unaffected callers', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-radar-'));
    try {
      fs.mkdirSync(path.join(tmp, 'ontology'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src', 'server-bun', 'routes'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src', 'viewer', 'renderers', 'meta-atlas'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src', 'pipeline'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src', 'mcp-app'), { recursive: true });

      // Stale LinkML without compiled output
      fs.writeFileSync(path.join(tmp, 'ontology', 'meta-kernel.linkml.yaml'), 'id: test\nname: meta_kernel\n', 'utf8');

      // Bun route not registered in OPERATION_CONTRACTS
      fs.writeFileSync(
        path.join(tmp, 'src', 'server-bun', 'routes', 'demoRoutes.ts'),
        `if (pathname === '/api/engine/unregistered-demo') {}\n`,
        'utf8'
      );
      fs.writeFileSync(path.join(tmp, 'src', 'pipeline', 'catalog.ts'), 'export const AGENT_OPERATION_SPECS = [];\n', 'utf8');
      fs.writeFileSync(path.join(tmp, 'src', 'viewer', 'transport.ts'), 'export const httpPlacidTransport = {};\n', 'utf8');
      fs.writeFileSync(path.join(tmp, 'src', 'mcp-app', 'McpPlacidTransport.ts'), 'export function createMcpPlacidTransport() {}\n', 'utf8');
      fs.writeFileSync(path.join(tmp, 'src', 'pipeline', 'mcp.ts'), '', 'utf8');
      fs.writeFileSync(path.join(tmp, 'src', 'pipeline', 'mcpAppExtension.ts'), '', 'utf8');

      // Connected files: changed util + unchanged caller + isolated orphan
      fs.writeFileSync(path.join(tmp, 'src', 'pipeline', 'sharedUtil.ts'), 'export const v = 1;\n', 'utf8');
      fs.writeFileSync(
        path.join(tmp, 'src', 'pipeline', 'consumerMod.ts'),
        "import { v } from './sharedUtil.js';\nexport const out = v + 1;\n",
        'utf8'
      );
      fs.writeFileSync(path.join(tmp, 'src', 'pipeline', 'isolatedOrphan.ts'), 'export const x = 42;\n', 'utf8');

      const report = runChangeRadar({
        repoRoot: tmp,
        changedFiles: ['src/pipeline/sharedUtil.ts', 'src/pipeline/isolatedOrphan.ts'],
      });

      expect(report.findings.some((f) => f.id === 'ontology:uncompiled:meta-kernel' && f.verdict === 'UPDATE_REQUIRED')).toBe(true);
      expect(report.findings.some((f) => f.id === 'contract:unregistered_bun_routes' && f.verdict === 'UPDATE_REQUIRED')).toBe(true);
      expect(report.findings.some((f) => f.targetPath === 'src/pipeline/sharedUtil.ts' && f.verdict === 'REVERIFY_REQUIRED')).toBe(true);
      expect(report.findings.some((f) => f.targetPath === 'src/pipeline/consumerMod.ts' && f.verdict === 'NO_CHANGE_NEEDED')).toBe(true);
      expect(report.findings.some((f) => f.targetPath === 'src/pipeline/isolatedOrphan.ts' && f.verdict === 'UNMAPPED')).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('audits the real Placid repo with zero contract/parity gaps, zero legacy divergence, and AST neighborhood mapping', () => {
    const report = runChangeRadar({ repoRoot: REPO_ROOT });
    expect(report.changedFiles.every((f) => !f.endsWith('/'))).toBe(true);
    expect(report.changedFiles.some((f) => f.startsWith('archive/'))).toBe(false);
    expect(report.summaryByVerdict.UPDATE_REQUIRED).toBe(0);
    expect(report.summaryByVerdict.LEGACY_DIVERGENCE).toBe(0);
    expect(report.summaryByVerdict.REVERIFY_REQUIRED).toBeGreaterThanOrEqual(1);
    expect(report.findings.some((f) => f.id === 'contract:unregistered_bun_routes')).toBe(false);
    expect(report.findings.some((f) => f.id === 'parity:verifiers_tab_jdm_hardcode')).toBe(false);
  });
});
