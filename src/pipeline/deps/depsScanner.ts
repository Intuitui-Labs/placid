import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyDependencyCandidate,
  isExcludedFromReleaseAge,
  parseMinimumReleaseAgeConfig,
  type CandidateClassification,
  type CohortInfo,
  type WaiverInfo,
} from './depsPolicy.js';

export interface DependencySourceRef {
  file: string;
  pkgName: string;
  current: string;
}

export interface UpgradeCandidate extends CandidateClassification {
  name: string;
  current: string;
  target: string;
  diff?: string;
  publishedAt?: string | null;
  provenanceDowngraded: boolean;
  is24hExcluded: boolean;
  cohortId: string | null;
  cohortName: string | null;
  sources: DependencySourceRef[];
}

export interface PrereleaseRadarItem {
  name: string;
  current: string;
  latest: string;
  preview: string;
  previewTag: string;
  sources: Array<{ file: string; pkgName: string; version: string }>;
}

export interface DependencyScanReport {
  repoRoot: string;
  generatedAt: string;
  durationMs: number;
  minimumReleaseAgeMinutes: number;
  toolchain: { node: string | null; pnpm: string | null };
  summary: {
    totalUpdates: number;
    safeCount: number;
    heldOrSacredCount: number;
    blocked24hCount: number;
    majorCount: number;
    untrustedCount: number;
    prereleaseCount: number;
  };
  candidates: UpgradeCandidate[];
  prereleases: PrereleaseRadarItem[];
}

export function parseTazeJsonOutput(rawOutput: string): Array<{
  name?: string;
  relative?: string;
  resolved?: Array<{
    name: string;
    currentVersion: string;
    targetVersion?: string;
    diff?: string;
    publishedAt?: string;
    provenance?: string;
  }>;
}> {
  if (!rawOutput) return [];
  const start = rawOutput.indexOf('[');
  const end = rawOutput.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    return JSON.parse(rawOutput.slice(start, end + 1));
  } catch {
    return [];
  }
}

function runTaze(repoRoot: string, mode: 'default' | 'major') {
  const args = [
    'pnpm',
    'dlx',
    'taze',
    ...(mode === 'major' ? ['major'] : []),
    '-r',
    '-l',
    '--json',
    '--no-node-version',
    '--ignore-paths',
    '"**/.tmp-worktrees/**,**/native-capabilities/**,**/node_modules/**,**/dist/**"',
  ];
  try {
    const out = execSync(args.join(' '), {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
      shell: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh',
      timeout: 120000,
    });
    return parseTazeJsonOutput(out);
  } catch (err) {
    const stdout = err && typeof err === 'object' && 'stdout' in err ? String((err as { stdout?: unknown }).stdout ?? '') : '';
    return parseTazeJsonOutput(stdout);
  }
}

function collectDeclaredPackages(repoRoot: string): Map<string, Array<{ file: string; pkgName: string; version: string }>> {
  const result = new Map<string, Array<{ file: string; pkgName: string; version: string }>>();
  const manifests: string[] = [];
  const rootPkg = path.join(repoRoot, 'package.json');
  if (fs.existsSync(rootPkg)) manifests.push(rootPkg);

  for (const dirName of ['packages', 'apps', 'services', 'tooling']) {
    const dir = path.join(repoRoot, dirName);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgFile = path.join(dir, entry.name, 'package.json');
      if (fs.existsSync(pkgFile)) manifests.push(pkgFile);
    }
  }

  for (const file of manifests) {
    try {
      const json = JSON.parse(fs.readFileSync(file, 'utf8')) as {
        name?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const rel = path.relative(repoRoot, file).replace(/\\/g, '/');
      for (const sec of ['dependencies', 'devDependencies'] as const) {
        for (const [name, ver] of Object.entries(json[sec] ?? {})) {
          if (ver.startsWith('workspace:') || ver.startsWith('link:') || ver === 'catalog:') continue;
          const list = result.get(name) ?? [];
          list.push({ file: rel, pkgName: json.name ?? rel, version: ver });
          result.set(name, list);
        }
      }
    } catch {}
  }
  return result;
}

async function fetchNpmDistTags(pkgName: string): Promise<Record<string, string> | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://registry.npmjs.org/${pkgName}`, {
      headers: { Accept: 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { 'dist-tags'?: Record<string, string> };
    return data['dist-tags'] ?? null;
  } catch {
    return null;
  }
}

function compareLooseSemver(a: string, b: string): number {
  const clean = (v: string) => v.replace(/^[^\d]*/, '').split('-')[0]!.split('.').map((n) => Number(n) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return 1;
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return -1;
  }
  return 0;
}

export async function scanRepositoryDependencies(opts: {
  repoRoot: string;
  includePrerelease?: boolean;
  cohorts?: Map<string, CohortInfo>;
  waivers?: Record<string, WaiverInfo>;
}): Promise<DependencyScanReport> {
  const startedAt = Date.now();
  const { repoRoot, includePrerelease = true, cohorts = new Map(), waivers = {} } = opts;

  const wsYamlPath = path.join(repoRoot, 'pnpm-workspace.yaml');
  const wsYamlText = fs.existsSync(wsYamlPath) ? fs.readFileSync(wsYamlPath, 'utf8') : '';
  const { minimumReleaseAgeMinutes, excludePatterns } = parseMinimumReleaseAgeConfig(wsYamlText);

  const minorPatchScan = runTaze(repoRoot, 'default');
  const majorScan = runTaze(repoRoot, 'major');

  const merged = new Map<
    string,
    {
      name: string;
      current: string;
      target: string;
      diff?: string;
      publishedAt?: string | null;
      provenanceDowngraded: boolean;
      sources: DependencySourceRef[];
    }
  >();

  const ingest = (scanList: ReturnType<typeof parseTazeJsonOutput>) => {
    for (const pkg of scanList) {
      const rel = (pkg.relative ?? '').replace(/\\/g, '/');
      if (rel.startsWith('.tmp-worktrees/') || rel.startsWith('native-capabilities/')) continue;
      for (const dep of pkg.resolved ?? []) {
        if (!dep.targetVersion || dep.currentVersion === dep.targetVersion) continue;
        const existing = merged.get(dep.name) ?? {
          name: dep.name,
          current: dep.currentVersion,
          target: dep.targetVersion,
          diff: dep.diff,
          publishedAt: dep.publishedAt ?? null,
          provenanceDowngraded: Boolean(dep.provenance && String(dep.provenance).includes('untrusted')),
          sources: [],
        };
        if (compareLooseSemver(dep.targetVersion, existing.target) > 0) {
          existing.target = dep.targetVersion;
          existing.diff = dep.diff;
          existing.publishedAt = dep.publishedAt ?? existing.publishedAt;
        }
        if (!existing.sources.some((s) => s.file === rel)) {
          existing.sources.push({ file: rel, pkgName: pkg.name ?? rel, current: dep.currentVersion });
        }
        merged.set(dep.name, existing);
      }
    }
  };

  ingest(minorPatchScan);
  ingest(majorScan);

  const candidates: UpgradeCandidate[] = [];
  for (const item of merged.values()) {
    const cohortInfo = cohorts.get(item.name) ?? null;
    const waiver = waivers[item.name] ?? null;
    const is24hExcluded = isExcludedFromReleaseAge(item.name, excludePatterns);
    const classification = classifyDependencyCandidate({
      name: item.name,
      current: item.current,
      target: item.target,
      diff: item.diff,
      publishedAt: item.publishedAt,
      provenanceDowngraded: item.provenanceDowngraded,
      cohortInfo,
      waiver,
      is24hExcluded,
      minimumReleaseAgeMinutes,
    });
    candidates.push({
      ...item,
      cohortId: cohortInfo?.cohortId ?? null,
      cohortName: cohortInfo?.cohortName ?? null,
      is24hExcluded,
      ...classification,
    });
  }

  const prereleases: PrereleaseRadarItem[] = [];
  if (includePrerelease) {
    const declared = collectDeclaredPackages(repoRoot);
    const probeNames = Array.from(declared.keys()).slice(0, 40);
    await Promise.all(
      probeNames.map(async (name) => {
        const tags = await fetchNpmDistTags(name);
        if (!tags) return;
        const latest = tags.latest;
        const current = declared.get(name)?.[0]?.version ?? '';
        for (const tag of ['next', 'beta', 'rc', 'canary']) {
          const cand = tags[tag];
          if (!cand) continue;
          if ((latest && compareLooseSemver(cand, latest) > 0) || compareLooseSemver(cand, current) > 0) {
            if (cand !== current.replace(/^[\^~]/, '')) {
              prereleases.push({
                name,
                current,
                latest: latest ?? 'n/a',
                preview: cand,
                previewTag: tag,
                sources: declared.get(name) ?? [],
              });
              break;
            }
          }
        }
      })
    );
  }

  const nvmrcPath = path.join(repoRoot, '.nvmrc');
  const rootPkgPath = path.join(repoRoot, 'package.json');
  const rootPkg = fs.existsSync(rootPkgPath) ? (JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as { packageManager?: string }) : {};

  return {
    repoRoot,
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    minimumReleaseAgeMinutes,
    toolchain: {
      node: fs.existsSync(nvmrcPath) ? fs.readFileSync(nvmrcPath, 'utf8').trim() : null,
      pnpm: rootPkg.packageManager ?? null,
    },
    summary: {
      totalUpdates: candidates.length,
      safeCount: candidates.filter((c) => c.safeToAutoApply).length,
      heldOrSacredCount: candidates.filter((c) => c.bucket === 'HELD_OR_SACRED').length,
      blocked24hCount: candidates.filter((c) => c.bucket === 'BLOCKED_24H').length,
      majorCount: candidates.filter((c) => c.bucket === 'MAJOR_REVIEW').length,
      untrustedCount: candidates.filter((c) => c.bucket === 'UNTRUSTED_PROVENANCE').length,
      prereleaseCount: prereleases.length,
    },
    candidates,
    prereleases,
  };
}
