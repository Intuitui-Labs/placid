import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { GraphPolicyConfig, TargetSlicePolicy } from './policy.js';

export const PROVENANCE_SCHEMA_VERSION = '1.0.0';
export const EXTRACTION_POLICY_VERSION = '1.0.0';

export type ProvenanceSupportStatus = 'supported' | 'degraded' | 'unsupported';

export interface SnapshotInputFile {
  path: string;
  status: 'tracked' | 'modified' | 'untracked';
  sha256: string;
  bytes: number;
}

export interface SubmoduleProvenance {
  path: string;
  revision: string;
  status: 'clean' | 'modified' | 'uninitialized' | 'unsupported';
  note?: string;
}

export interface AnalyzerToolVersion {
  analyzer: string;
  packageName?: string;
  enabled: boolean;
  version: string | null;
  available: boolean;
  note?: string;
}

export interface UnsupportedInputRecord {
  path: string;
  kind: 'git-lfs' | 'custom-git-filter' | 'submodule' | 'symlink-escape';
  reason: string;
}

export interface SnapshotProvenanceManifest {
  schemaVersion: string;
  generatedAt: string;
  repoRoot: string;
  targetId: string;
  policyVersion: string;
  policyHash: string;
  graphArtifact: string;
  graphSha256: string | null;
  supportedStatus: ProvenanceSupportStatus;
  supportReasons: string[];
  git: {
    isGitRepo: boolean;
    headCommit: string | null;
    headBranch: string | null;
    dirty: boolean;
    trackedModified: string[];
    includedUntracked: string[];
    excludedGeneratedPaths: string[];
    submodules: SubmoduleProvenance[];
    unsupportedInputs: UnsupportedInputRecord[];
  };
  inputCount: number;
  inputDigestSha256: string;
  inputFiles: SnapshotInputFile[];
  toolVersions: AnalyzerToolVersion[];
}

export class UnsupportedRepositoryInputError extends Error {
  readonly manifest: SnapshotProvenanceManifest;

  constructor(manifest: SnapshotProvenanceManifest) {
    const details = manifest.supportReasons.join('; ');
    super(`Unsupported repository input for provenance snapshot: ${details}`);
    this.name = 'UnsupportedRepositoryInputError';
    this.manifest = manifest;
  }
}

const DEFAULT_EXCLUDED_DIR_NAMES = new Set([
  '.git',
  '.tmp',
  'dist',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  'coverage',
  '.turbo',
  '.next',
  '.cache',
  'target',
  'archive',
]);

const LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1';

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}

function sha256Buffer(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function tryGit(repoRoot: string, args: string[]): { ok: boolean; stdout: string } {
  try {
    const stdout = execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 20 * 1024 * 1024,
    });
    return { ok: true, stdout };
  } catch {
    return { ok: false, stdout: '' };
  }
}

function resolveInstalledPackageVersion(repoRoot: string, pkgName: string): string | null {
  let cursor = repoRoot;
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(cursor, 'node_modules', ...pkgName.split('/'), 'package.json');
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { version?: string };
        return parsed.version ?? null;
      } catch {
        return null;
      }
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  // Fallback to package.json declared version in repoRoot if present
  const rootPkgPath = path.join(repoRoot, 'package.json');
  if (fs.existsSync(rootPkgPath)) {
    try {
      const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      return rootPkg.dependencies?.[pkgName] ?? rootPkg.devDependencies?.[pkgName] ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

function collectToolVersions(repoRoot: string, policy: GraphPolicyConfig): AnalyzerToolVersion[] {
  const scipVer = resolveInstalledPackageVersion(repoRoot, '@sourcegraph/scip-typescript');
  const tsVer = resolveInstalledPackageVersion(repoRoot, 'typescript');
  const depCruiseVer = resolveInstalledPackageVersion(repoRoot, 'dependency-cruiser');
  const treeSitterVer = resolveInstalledPackageVersion(repoRoot, 'web-tree-sitter');
  const ajvVer = resolveInstalledPackageVersion(repoRoot, 'ajv');

  return [
    {
      analyzer: 'node',
      enabled: true,
      version: process.version,
      available: true,
    },
    {
      analyzer: 'ajv-linkml-validator',
      packageName: 'ajv',
      enabled: true,
      version: ajvVer,
      available: ajvVer !== null,
    },
    {
      analyzer: 'scip',
      packageName: policy.analyzers.scip.tool,
      enabled: policy.analyzers.scip.enabled,
      version: scipVer ?? tsVer,
      available: policy.analyzers.scip.enabled && scipVer !== null,
      note: scipVer ? `typescript=${tsVer ?? 'unknown'}` : undefined,
    },
    {
      analyzer: 'dependency-cruiser',
      packageName: 'dependency-cruiser',
      enabled: policy.analyzers.dependencyCruiser.enabled,
      version: depCruiseVer,
      available: policy.analyzers.dependencyCruiser.enabled && depCruiseVer !== null,
      note: policy.analyzers.dependencyCruiser.enabled
        ? undefined
        : 'Disabled by graph-policy.config.json (import layer unavailable)',
    },
    {
      analyzer: 'tree-sitter',
      packageName: 'web-tree-sitter',
      enabled: policy.analyzers.treeSitter.enabled,
      version: treeSitterVer,
      available: policy.analyzers.treeSitter.enabled && treeSitterVer !== null,
      note: policy.analyzers.treeSitter.reason,
    },
    {
      analyzer: 'joern',
      enabled: policy.analyzers.joern.enabled,
      version: null,
      available: false,
      note: policy.analyzers.joern.enabled ? `Reads ${policy.analyzers.joern.cpgPath}` : 'Disabled by policy',
    },
    {
      analyzer: 'codeql',
      enabled: policy.analyzers.codeql.enabled,
      version: null,
      available: false,
      note: policy.analyzers.codeql.enabled ? `Reads ${policy.analyzers.codeql.dbPath}` : 'Disabled by policy',
    },
  ];
}

function isInTargetScope(relPosix: string, normalizedPrefixes: string[]): boolean {
  if (normalizedPrefixes.length === 0) return true;
  return normalizedPrefixes.some((prefix) => relPosix === prefix || relPosix.startsWith(`${prefix}/`));
}

function collectGitAttributesFilters(repoRoot: string): Array<{ file: string; filter: string; line: string }> {
  const findings: Array<{ file: string; filter: string; line: string }> = [];
  const rootAttr = path.join(repoRoot, '.gitattributes');
  if (fs.existsSync(rootAttr) && fs.statSync(rootAttr).isFile()) {
    const lines = fs.readFileSync(rootAttr, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const match = /(?:^|\s)filter=([^\s]+)/.exec(line);
      if (match?.[1] && match[1] !== 'text') {
        findings.push({ file: '.gitattributes', filter: match[1], line });
      }
    }
  }
  const gitInfoAttr = path.join(repoRoot, '.git', 'info', 'attributes');
  if (fs.existsSync(gitInfoAttr) && fs.statSync(gitInfoAttr).isFile()) {
    const lines = fs.readFileSync(gitInfoAttr, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const match = /(?:^|\s)filter=([^\s]+)/.exec(line);
      if (match?.[1] && match[1] !== 'text') {
        findings.push({ file: '.git/info/attributes', filter: match[1], line });
      }
    }
  }
  return findings;
}

function collectSubmodules(repoRoot: string): SubmoduleProvenance[] {
  const results: SubmoduleProvenance[] = [];
  const statusRes = tryGit(repoRoot, ['submodule', 'status']);
  if (statusRes.ok && statusRes.stdout.trim()) {
    for (const rawLine of statusRes.stdout.split(/\r?\n/)) {
      if (!rawLine.trim()) continue;
      const prefix = rawLine[0];
      const parts = rawLine.slice(1).trim().split(/\s+/);
      const revision = parts[0] ?? 'unknown';
      const subPath = toPosix(parts[1] ?? '');
      if (!subPath) continue;
      const status: SubmoduleProvenance['status'] =
        prefix === '-'
          ? 'uninitialized'
          : prefix === '+'
            ? 'modified'
            : prefix === 'U'
              ? 'unsupported'
              : 'clean';
      results.push({
        path: subPath,
        revision,
        status,
        note: status === 'uninitialized' ? 'Uninitialized git submodule' : 'Gitlink submodule entry',
      });
    }
    return results;
  }

  // Fallback check via git ls-files --stage (mode 160000 = gitlink)
  const stageRes = tryGit(repoRoot, ['ls-files', '--stage']);
  if (stageRes.ok && stageRes.stdout) {
    for (const line of stageRes.stdout.split(/\r?\n/)) {
      if (!line.startsWith('160000 ')) continue;
      const tabIdx = line.indexOf('\t');
      if (tabIdx < 0) continue;
      const meta = line.slice(0, tabIdx).trim().split(/\s+/);
      const subPath = toPosix(line.slice(tabIdx + 1).trim());
      results.push({
        path: subPath,
        revision: meta[1] ?? 'unknown',
        status: 'unsupported',
        note: 'Gitlink (mode 160000) submodule detected without resolved recursive checkout',
      });
    }
  }
  return results;
}

function walkFilesInDir(
  repoRoot: string,
  canonicalRoot: string,
  dirAbs: string,
  excludedRelPrefixes: string[],
  excludedRecorded: Set<string>,
  collected: Set<string>,
  unsupportedInputs: UnsupportedInputRecord[]
): void {
  if (!fs.existsSync(dirAbs)) return;
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirAbs, entry.name);
    const relPosix = toPosix(path.relative(repoRoot, fullPath));
    if (!relPosix || relPosix.startsWith('..')) continue;

    if (
      DEFAULT_EXCLUDED_DIR_NAMES.has(entry.name) ||
      excludedRelPrefixes.some((p) => relPosix === p || relPosix.startsWith(`${p}/`))
    ) {
      excludedRecorded.add(relPosix);
      continue;
    }

    if (entry.isSymbolicLink()) {
      try {
        const real = fs.realpathSync(fullPath);
        const normRoot = canonicalRoot.endsWith(path.sep) ? canonicalRoot : canonicalRoot + path.sep;
        if (real !== canonicalRoot && !real.startsWith(normRoot)) {
          unsupportedInputs.push({
            path: relPosix,
            kind: 'symlink-escape',
            reason: `Symlink points outside repository root (${real})`,
          });
          continue;
        }
        const stat = fs.statSync(real);
        if (stat.isDirectory()) {
          walkFilesInDir(
            repoRoot,
            canonicalRoot,
            fullPath,
            excludedRelPrefixes,
            excludedRecorded,
            collected,
            unsupportedInputs
          );
        } else if (stat.isFile()) {
          collected.add(relPosix);
        }
      } catch {
        unsupportedInputs.push({
          path: relPosix,
          kind: 'symlink-escape',
          reason: 'Unresolvable or dangling symlink inside target scope',
        });
      }
      continue;
    }

    if (entry.isDirectory()) {
      walkFilesInDir(repoRoot, canonicalRoot, fullPath, excludedRelPrefixes, excludedRecorded, collected, unsupportedInputs);
    } else if (entry.isFile()) {
      collected.add(relPosix);
    }
  }
}

export function buildInputProvenanceManifest(opts: {
  repoRoot: string;
  policy: GraphPolicyConfig;
  target: TargetSlicePolicy;
  outDir: string;
}): SnapshotProvenanceManifest {
  const canonicalRoot = fs.existsSync(opts.repoRoot) ? fs.realpathSync(opts.repoRoot) : path.resolve(opts.repoRoot);
  const canonicalOutDir = fs.existsSync(opts.outDir)
    ? fs.realpathSync(opts.outDir)
    : path.resolve(opts.outDir);

  const normalizedPrefixes = opts.target.paths.map((p) => toPosix(p).replace(/\/$/, ''));
  const excludedRelPrefixes = ['.tmp', 'dist', 'node_modules', '.git'];
  const relOutDir = toPosix(path.relative(canonicalRoot, canonicalOutDir));
  if (relOutDir && !relOutDir.startsWith('..') && !path.isAbsolute(relOutDir)) {
    excludedRelPrefixes.push(relOutDir.replace(/\/$/, ''));
  }

  const headRes = tryGit(canonicalRoot, ['rev-parse', 'HEAD']);
  const branchRes = tryGit(canonicalRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const isGitRepo = headRes.ok || tryGit(canonicalRoot, ['rev-parse', '--is-inside-work-tree']).stdout.trim() === 'true';

  const modifiedSet = new Set<string>();
  const untrackedSet = new Set<string>();
  const excludedRecorded = new Set<string>();
  const unsupportedInputs: UnsupportedInputRecord[] = [];
  const supportReasons: string[] = [];

  if (isGitRepo) {
    const statusRes = tryGit(canonicalRoot, ['status', '--porcelain=v1', '-uall', '--', ...opts.target.paths]);
    if (statusRes.ok && statusRes.stdout) {
      for (const line of statusRes.stdout.split(/\r?\n/)) {
        if (line.length < 4) continue;
        const code = line.slice(0, 2);
        let rawRel = line.slice(3).trim();
        const arrowIdx = rawRel.indexOf(' -> ');
        if (arrowIdx >= 0) rawRel = rawRel.slice(arrowIdx + 4);
        rawRel = toPosix(rawRel).replace(/^"|"$/g, '');

        if (excludedRelPrefixes.some((p) => rawRel === p || rawRel.startsWith(`${p}/`))) {
          excludedRecorded.add(rawRel);
          continue;
        }
        if (!isInTargetScope(rawRel, normalizedPrefixes)) continue;

        if (code === '??') {
          untrackedSet.add(rawRel);
        } else {
          modifiedSet.add(rawRel);
        }
      }
    }
  }

  // Collect all concrete source files inside target.paths (excluding generated output dirs)
  const fileSet = new Set<string>();
  for (const targetRel of normalizedPrefixes) {
    const targetAbs = path.join(canonicalRoot, targetRel);
    if (!fs.existsSync(targetAbs)) continue;
    const st = fs.statSync(targetAbs);
    if (st.isFile()) {
      fileSet.add(targetRel);
    } else if (st.isDirectory()) {
      walkFilesInDir(
        canonicalRoot,
        canonicalRoot,
        targetAbs,
        excludedRelPrefixes,
        excludedRecorded,
        fileSet,
        unsupportedInputs
      );
    }
  }
  if (opts.target.tsconfig) {
    const tsconfigRel = toPosix(opts.target.tsconfig);
    const tsconfigAbs = path.join(canonicalRoot, tsconfigRel);
    if (fs.existsSync(tsconfigAbs) && fs.statSync(tsconfigAbs).isFile()) {
      fileSet.add(tsconfigRel);
    }
  }

  // Check submodules
  const submodules = isGitRepo ? collectSubmodules(canonicalRoot) : [];
  for (const sub of submodules) {
    if (isInTargetScope(sub.path, normalizedPrefixes) || sub.status === 'uninitialized' || sub.status === 'unsupported') {
      unsupportedInputs.push({
        path: sub.path,
        kind: 'submodule',
        reason: `Submodule ${sub.path} (${sub.revision}, status=${sub.status}) is not traversed for verified extraction`,
      });
    }
  }

  // Check Git LFS / custom filters in .gitattributes
  if (isGitRepo) {
    for (const attr of collectGitAttributesFilters(canonicalRoot)) {
      const kind = attr.filter.toLowerCase() === 'lfs' ? 'git-lfs' : 'custom-git-filter';
      unsupportedInputs.push({
        path: attr.file,
        kind,
        reason: `Git attribute filter=${attr.filter} (${attr.line}) requires external smudge/clean filter`,
      });
    }
  }

  // Hash all included input files and detect LFS pointer blobs
  const sortedPaths = Array.from(fileSet).sort();
  const inputFiles: SnapshotInputFile[] = [];
  for (const relPosix of sortedPaths) {
    const absPath = path.join(canonicalRoot, relPosix);
    if (!fs.existsSync(absPath)) continue;
    const buf = fs.readFileSync(absPath);
    if (buf.subarray(0, 128).toString('utf8').startsWith(LFS_POINTER_PREFIX)) {
      unsupportedInputs.push({
        path: relPosix,
        kind: 'git-lfs',
        reason: `Git LFS pointer file detected instead of materialized source content (${relPosix})`,
      });
    }
    const status: SnapshotInputFile['status'] = untrackedSet.has(relPosix)
      ? 'untracked'
      : modifiedSet.has(relPosix)
        ? 'modified'
        : 'tracked';
    inputFiles.push({
      path: relPosix,
      status,
      sha256: sha256Buffer(buf),
      bytes: buf.byteLength,
    });
  }

  const inputDigestSource = inputFiles.map((f) => `${f.path}:${f.status}:${f.sha256}\n`).join('');
  const inputDigestSha256 = sha256Buffer(inputDigestSource);

  const policyHash = sha256Buffer(
    JSON.stringify({
      policyVersion: EXTRACTION_POLICY_VERSION,
      target: opts.target,
      analyzers: opts.policy.analyzers,
      ontology: opts.policy.ontology,
      storageBackend: opts.policy.storageBackend.active,
    })
  );

  const toolVersions = collectToolVersions(canonicalRoot, opts.policy);

  let supportedStatus: ProvenanceSupportStatus = 'supported';
  if (unsupportedInputs.length > 0) {
    supportedStatus = 'unsupported';
    for (const u of unsupportedInputs) supportReasons.push(u.reason);
  } else if (!isGitRepo) {
    supportedStatus = 'degraded';
    supportReasons.push('Repository root is not a Git repository; revision and dirty state are unavailable.');
  } else if (!opts.policy.analyzers.dependencyCruiser.enabled) {
    // Supported for SCIP extraction, with explicit coverage note in manifest
    supportReasons.push('dependency-cruiser is disabled in graph-policy.config.json; import layer omitted.');
  }

  return {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    repoRoot: toPosix(canonicalRoot),
    targetId: opts.target.id,
    policyVersion: EXTRACTION_POLICY_VERSION,
    policyHash,
    graphArtifact: `graph-${opts.target.id}.json`,
    graphSha256: null,
    supportedStatus,
    supportReasons,
    git: {
      isGitRepo,
      headCommit: headRes.ok ? headRes.stdout.trim() : null,
      headBranch: branchRes.ok ? branchRes.stdout.trim() : null,
      dirty: modifiedSet.size > 0 || untrackedSet.size > 0,
      trackedModified: Array.from(modifiedSet).sort(),
      includedUntracked: Array.from(untrackedSet).sort(),
      excludedGeneratedPaths: Array.from(excludedRecorded).sort(),
      submodules,
      unsupportedInputs,
    },
    inputCount: inputFiles.length,
    inputDigestSha256,
    inputFiles,
    toolVersions,
  };
}

export function writeProvenanceArtifact(opts: {
  outDir: string;
  targetId: string;
  manifest: SnapshotProvenanceManifest;
  primaryArtifactPath: string;
}): { provenancePath: string; manifest: SnapshotProvenanceManifest } {
  fs.mkdirSync(opts.outDir, { recursive: true });
  const artifactExists = fs.existsSync(opts.primaryArtifactPath);
  const finalized: SnapshotProvenanceManifest = {
    ...opts.manifest,
    graphArtifact: path.basename(opts.primaryArtifactPath),
    graphSha256: artifactExists ? sha256Buffer(fs.readFileSync(opts.primaryArtifactPath)) : null,
  };
  const provenancePath = path.join(opts.outDir, `graph-${opts.targetId}.provenance.json`);
  fs.writeFileSync(provenancePath, JSON.stringify(finalized, null, 2), 'utf8');
  return { provenancePath, manifest: finalized };
}
