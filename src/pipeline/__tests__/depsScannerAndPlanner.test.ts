import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseTazeJsonOutput, planDependencyUpgrades } from '../deps/index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('graph-pipeline/deps scanner & dry-run planner', () => {
  it('parses noisy taze JSON output cleanly', () => {
    const sample = 'warn header\n[{"name":"placid","relative":"package.json","resolved":[{"name":"zod","currentVersion":"4.6.7","targetVersion":"4.6.8","diff":"patch"}]}]\nDone';
    const parsed = parseTazeJsonOutput(sample);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.resolved?.[0]?.name).toBe('zod');
  });

  it('produces a deterministic dry-run plan without modifying files on disk', () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-deps-plan-'));
    tempDirs.push(tmpRepo);

    const wsYaml = "minimumReleaseAge: 1440\nminimumReleaseAgeExclude:\n  - '@expo/*'\noverrides:\n  'react-native-skia': '^3.11.0'\n";
    fs.writeFileSync(path.join(tmpRepo, 'pnpm-workspace.yaml'), wsYaml, 'utf8');
    fs.writeFileSync(path.join(tmpRepo, 'package.json'), JSON.stringify({ name: 'tmp', dependencies: { zod: '^4.6.0' } }, null, 2));

    const plan = planDependencyUpgrades({
      repoRoot: tmpRepo,
      exclude24h: ['react-native-skia'],
      selections: [
        { name: 'react-native-skia', target: '^3.13.1', sources: [{ file: 'package.json', pkgName: 'tmp', current: '^3.11.0' }] },
        { name: 'zod', target: '^4.6.7', sources: [{ file: 'package.json', pkgName: 'tmp', current: '^4.6.0' }] },
      ],
    });

    expect(plan.dryRun).toBe(true);
    expect(plan.changes.some((c) => c.action === 'add-24h-exclude' && c.file === 'pnpm-workspace.yaml')).toBe(true);
    expect(plan.changes.some((c) => c.action === 'update-override' && c.file === 'pnpm-workspace.yaml')).toBe(true);
    expect(plan.changes.some((c) => c.action === 'update-manifest' && c.file === 'package.json')).toBe(true);
    expect(plan.commands).toEqual(['pnpm install --no-frozen-lockfile']);

    // Verify disk stayed untouched
    expect(fs.readFileSync(path.join(tmpRepo, 'pnpm-workspace.yaml'), 'utf8')).toBe(wsYaml);
  });
});
