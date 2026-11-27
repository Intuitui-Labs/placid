import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  isExcludedFromReleaseAge,
  parseMinimumReleaseAgeConfig,
  updateWorkspaceOverrides,
} from './depsPolicy.js';
import type { DependencySourceRef } from './depsScanner.js';

export interface UpgradeSelection {
  name: string;
  target: string;
  sources?: DependencySourceRef[];
}

export interface PlannedFileChange {
  file: string;
  action: 'update-manifest' | 'update-override' | 'add-24h-exclude' | 'update-toolchain';
  detail: string;
}

export interface UpgradeDryRunPlan {
  repoRoot: string;
  dryRun: true;
  selectionCount: number;
  exclude24h: string[];
  changes: PlannedFileChange[];
  commands: string[];
}

/**
 * Pure dry-run planner: computes exact manifest, override, and toolchain edits
 * without modifying any file on disk.
 */
export function planDependencyUpgrades(opts: {
  repoRoot: string;
  selections: UpgradeSelection[];
  exclude24h?: string[];
}): UpgradeDryRunPlan {
  const { repoRoot, selections, exclude24h = [] } = opts;
  const changes: PlannedFileChange[] = [];

  const wsYamlPath = path.join(repoRoot, 'pnpm-workspace.yaml');
  const wsYamlText = fs.existsSync(wsYamlPath) ? fs.readFileSync(wsYamlPath, 'utf8') : '';
  const { excludePatterns } = parseMinimumReleaseAgeConfig(wsYamlText);

  for (const pkgName of exclude24h) {
    if (wsYamlText && !isExcludedFromReleaseAge(pkgName, excludePatterns)) {
      changes.push({
        file: 'pnpm-workspace.yaml',
        action: 'add-24h-exclude',
        detail: `Add '${pkgName}' to minimumReleaseAgeExclude`,
      });
    }
  }

  for (const sel of selections) {
    if (!sel.name || !sel.target) continue;
    if (sel.name === 'node') {
      changes.push({ file: '.nvmrc', action: 'update-toolchain', detail: `node -> ${sel.target}` });
      continue;
    }
    if (sel.name === 'pnpm') {
      changes.push({
        file: 'package.json',
        action: 'update-toolchain',
        detail: `packageManager -> pnpm@${sel.target.replace(/^[\^~]/, '')}`,
      });
      continue;
    }

    if (wsYamlText) {
      const nextWs = updateWorkspaceOverrides(wsYamlText, sel.name, sel.target);
      if (nextWs !== wsYamlText) {
        changes.push({
          file: 'pnpm-workspace.yaml',
          action: 'update-override',
          detail: `override ${sel.name} -> ${sel.target}`,
        });
      }
    }

    for (const src of sel.sources ?? []) {
      if (!src.file || src.file === 'pnpm-workspace.yaml') continue;
      if (src.file.startsWith('pnpm-workspace')) {
        changes.push({
          file: 'pnpm-workspace.yaml',
          action: 'update-override',
          detail: `${sel.name}: ${src.current} -> ${sel.target}`,
        });
        continue;
      }
      changes.push({
        file: src.file,
        action: 'update-manifest',
        detail: `${sel.name}: ${src.current} -> ${sel.target}`,
      });
    }
  }

  return {
    repoRoot,
    dryRun: true,
    selectionCount: selections.length,
    exclude24h,
    changes,
    commands: selections.length > 0 ? ['pnpm install --no-frozen-lockfile'] : [],
  };
}

function runCommandAsync(cmd: string, args: string[], cwd: string, onLog: (line: string) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, shell: process.platform === 'win32' });
    child.stdout.on('data', (d) => onLog(d.toString()));
    child.stderr.on('data', (d) => onLog(d.toString()));
    child.on('close', (code) => resolve(code === 0));
  });
}

/**
 * Applies explicitly approved dependency upgrades inside repoRoot and runs pnpm install.
 */
export async function applyDependencyUpgrades(opts: {
  repoRoot: string;
  selections: UpgradeSelection[];
  exclude24h?: string[];
  onProgress?: (ev: { step?: string; status?: 'running' | 'done' | 'failed'; log?: string }) => void;
}): Promise<{ ok: boolean; failedStep?: string; plan: UpgradeDryRunPlan }> {
  const { repoRoot, selections, exclude24h = [], onProgress = () => {} } = opts;
  const plan = planDependencyUpgrades({ repoRoot, selections, exclude24h });

  const wsYamlPath = path.join(repoRoot, 'pnpm-workspace.yaml');
  if (fs.existsSync(wsYamlPath)) {
    let wsText = fs.readFileSync(wsYamlPath, 'utf8');
    let wsChanged = false;
    const { excludePatterns } = parseMinimumReleaseAgeConfig(wsText);

    for (const pkgName of exclude24h) {
      if (!isExcludedFromReleaseAge(pkgName, excludePatterns)) {
        wsText = wsText.replace(/^minimumReleaseAgeExclude:\s*\r?\n/m, `minimumReleaseAgeExclude:\n  - '${pkgName}'\n`);
        wsChanged = true;
      }
    }

    for (const sel of selections) {
      const nextWs = updateWorkspaceOverrides(wsText, sel.name, sel.target);
      if (nextWs !== wsText) {
        wsText = nextWs;
        wsChanged = true;
      }
    }

    if (wsChanged) fs.writeFileSync(wsYamlPath, wsText, 'utf8');
  }

  for (const sel of selections) {
    if (!sel.name || !sel.target) continue;
    if (sel.name === 'node') {
      fs.writeFileSync(path.join(repoRoot, '.nvmrc'), `${sel.target.replace(/^v/, '')}\n`, 'utf8');
      continue;
    }
    if (sel.name === 'pnpm') {
      const rootPkgPath = path.join(repoRoot, 'package.json');
      if (fs.existsSync(rootPkgPath)) {
        const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as { packageManager?: string };
        rootPkg.packageManager = `pnpm@${sel.target.replace(/^[\^~]/, '')}`;
        fs.writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + '\n', 'utf8');
      }
      continue;
    }

    for (const src of sel.sources ?? []) {
      if (!src.file || src.file === 'pnpm-workspace.yaml') continue;
      const manifestPath = path.join(repoRoot, src.file);
      if (!fs.existsSync(manifestPath)) continue;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      let touched = false;
      for (const sec of ['dependencies', 'devDependencies'] as const) {
        if (manifest[sec]?.[sel.name]) {
          manifest[sec]![sel.name] = sel.target;
          touched = true;
        }
      }
      if (touched) fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    }
  }

  onProgress({ step: 'Install lockfile', status: 'running' });
  const ok = await runCommandAsync('pnpm', ['install', '--no-frozen-lockfile'], repoRoot, (line) => onProgress({ log: line }));
  if (!ok) {
    onProgress({ step: 'Install lockfile', status: 'failed' });
    return { ok: false, failedStep: 'Install lockfile', plan };
  }
  onProgress({ step: 'Install lockfile', status: 'done' });
  return { ok: true, plan };
}
