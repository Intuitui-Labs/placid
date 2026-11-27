import fs from 'node:fs';
import path from 'node:path';
import type { MetaAtlasStore } from './db.js';
import type { ChangePropagator } from './propagator.js';

const IGNORED_SEGMENTS = new Set([
  '.git',
  'node_modules',
  '.tmp',
  'dist',
  'dist-mcp',
  '__pycache__',
  'target',
  '.venv',
  'archive',
]);

function normalizeRelPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isIgnoredRelPath(rel: string): boolean {
  const parts = normalizeRelPath(rel).split('/').filter(Boolean);
  return parts.some((p) => IGNORED_SEGMENTS.has(p));
}

/**
 * Resolves modified workspace file paths to matching holons, modules, or governing verifier atoms/tasks
 * so disk edits cleanly propagate Fascia staleness and SSE updates.
 */
export function resolveEntitiesForWorkspacePath(
  store: MetaAtlasStore,
  packId: string,
  relPath: string
): string[] {
  const norm = normalizeRelPath(relPath);
  const matched = new Set<string>();
  const holons = store.listHolons(packId);

  for (const h of holons) {
    const desc = h.description ? normalizeRelPath(h.description) : '';
    const hid = normalizeRelPath(h.id);
    if (desc === norm || hid === norm || (h.rung_id === 'file' && norm.endsWith(`/${desc}`))) {
      matched.add(h.id);
    }
  }

  const manifest = store.getPackManifest(packId);
  const pkgRoots: Record<string, string> = {
    ...(packId === 'placid'
      ? {
          'src/pipeline': 'pkg_pipeline',
          'src/server-bun': 'pkg_bun_spine',
          'src/viewer': 'pkg_viewer',
          'src/perspectives': 'pkg_viewer',
          'services/engine-py': 'pkg_engine_py',
          /** @deprecated Archived under archive/legacy-rust/ */
          'crates/core-rust': 'pkg_pipeline',
        }
      : {}),
    ...(manifest?.source_graph?.package_roots ?? {}),
  };

  if (matched.size === 0) {
    const parts = norm.split('/').filter(Boolean);
    const modPrefix = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0] ?? '';
    if (modPrefix && holons.some((h) => h.id === `mod:${modPrefix}`)) {
      matched.add(`mod:${modPrefix}`);
    } else {
      const sortedRoots = Object.entries(pkgRoots).sort((a, b) => b[0].length - a[0].length);
      for (const [prefix, pkgId] of sortedRoots) {
        if ((norm === prefix || norm.startsWith(`${prefix}/`)) && holons.some((h) => h.id === pkgId)) {
          matched.add(pkgId);
          break;
        }
      }
    }
  }

  if (manifest) {
    const verifierPaths = [
      manifest.verifiers?.cue,
      manifest.verifiers?.alloy,
      manifest.verifiers?.shacl,
      manifest.verifiers?.jdm,
      manifest.dynamics?.model_file,
    ]
      .filter((p): p is string => Boolean(p))
      .map(normalizeRelPath);

    if (verifierPaths.includes(norm)) {
      for (const a of store.listAtoms(packId).slice(0, 3)) {
        matched.add(a.id);
      }
      for (const w of store.listWorkNodes(packId)) {
        if (w.status === 'completed' || w.status === 'running') {
          matched.add(w.node_id);
        }
      }
    }
  }

  return Array.from(matched);
}

export function triggerFasciaForChangedFiles(
  store: MetaAtlasStore,
  propagator: ChangePropagator,
  packId: string,
  relPaths: string[],
  originLabel = 'workspace_watch'
): {
  packId: string;
  scannedFiles: number;
  matchedEntityIds: string[];
  staleCount: number;
} {
  const matchedIds = new Set<string>();
  for (const raw of relPaths) {
    const norm = normalizeRelPath(raw);
    if (!norm || isIgnoredRelPath(norm)) continue;
    for (const id of resolveEntitiesForWorkspacePath(store, packId, norm)) {
      matchedIds.add(id);
    }
  }

  for (const sourceId of matchedIds) {
    propagator.propagateChange(packId, {
      sourceId,
      changeType: 'workspace_file_changed',
      summary: `${originLabel}: disk edit impacted "${sourceId}"`,
    });
  }

  return {
    packId,
    scannedFiles: relPaths.length,
    matchedEntityIds: Array.from(matchedIds),
    staleCount: store.listStaleness(packId).length,
  };
}

export function parseGitPorcelainPaths(stdout: string): string[] {
  const paths: string[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (line.length < 4) continue;
    let filePart = line.slice(3).trim();
    const arrow = filePart.indexOf(' -> ');
    if (arrow >= 0) filePart = filePart.slice(arrow + 4).trim();
    if (filePart.startsWith('"') && filePart.endsWith('"')) {
      filePart = filePart.slice(1, -1);
    }
    if (filePart) paths.push(normalizeRelPath(filePart));
  }
  return paths;
}

export function syncGitDiffToFascia(
  repoRoot: string,
  store: MetaAtlasStore,
  propagator: ChangePropagator,
  packId: string
): {
  packId: string;
  dirtyFiles: string[];
  matchedEntityIds: string[];
  staleCount: number;
} {
  const res = Bun.spawnSync(['git', 'status', '--porcelain', '-uall'], {
    cwd: repoRoot,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (res.exitCode !== 0) {
    throw new Error(`git status failed: ${res.stderr.toString().trim()}`);
  }
  const dirtyFiles = parseGitPorcelainPaths(res.stdout.toString());
  const propRes = triggerFasciaForChangedFiles(store, propagator, packId, dirtyFiles, 'git_diff_sync');
  return {
    packId,
    dirtyFiles,
    matchedEntityIds: propRes.matchedEntityIds,
    staleCount: propRes.staleCount,
  };
}

export class WorkspaceWatcher {
  private watcher: fs.FSWatcher | null = null;
  private pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastEvents: Array<{ atUtc: string; files: string[]; matched: number }> = [];

  constructor(
    private readonly repoRoot: string,
    private readonly store: MetaAtlasStore,
    private readonly propagator: ChangePropagator
  ) {}

  isRunning(): boolean {
    return Boolean(this.watcher);
  }

  getStatus(): { enabled: boolean; repoRoot: string; recentBatches: Array<{ atUtc: string; files: string[]; matched: number }> } {
    return {
      enabled: this.isRunning(),
      repoRoot: this.repoRoot,
      recentBatches: [...this.lastEvents],
    };
  }

  start(): boolean {
    if (this.watcher) return true;
    try {
      this.watcher = fs.watch(this.repoRoot, { recursive: true }, (_evt, filename) => {
        if (!filename) return;
        const norm = normalizeRelPath(String(filename));
        if (!norm || isIgnoredRelPath(norm)) return;
        this.pending.add(norm);
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flushBatch(), 350);
      });
      return true;
    } catch {
      this.watcher = null;
      return false;
    }
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending.clear();
    this.watcher?.close();
    this.watcher = null;
  }

  private flushBatch(): void {
    if (this.pending.size === 0) return;
    const files = Array.from(this.pending);
    this.pending.clear();
    const activePack = this.store.getActivePackId();
    if (!activePack) return;

    const result = triggerFasciaForChangedFiles(this.store, this.propagator, activePack, files, 'fs_watch');
    if (result.matchedEntityIds.length > 0) {
      this.lastEvents.unshift({
        atUtc: new Date().toISOString(),
        files: files.slice(0, 8),
        matched: result.matchedEntityIds.length,
      });
      if (this.lastEvents.length > 10) this.lastEvents.length = 10;
    }
  }
}
