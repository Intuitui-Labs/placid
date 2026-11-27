import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_GRAPH_POLICY, type GraphPolicyConfig } from '../policy.js';
import {
  buildInputProvenanceManifest,
  UnsupportedRepositoryInputError,
  writeProvenanceArtifact,
} from '../provenance.js';
import { runExtractionPipeline } from '../cli.js';

const tempDirs: string[] = [];

function makeTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-prov-'));
  tempDirs.push(dir);
  execFileSync('git', ['init'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@placid.local'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Placid Test'], { cwd: dir, stdio: 'ignore' });

  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'export const a = 1;\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'src', 'b.ts'), 'export const b = 2;\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}\n', 'utf8');
  execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'initial'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

const TEST_POLICY: GraphPolicyConfig = {
  ...DEFAULT_GRAPH_POLICY,
  targets: [
    {
      id: 'sample',
      label: 'Sample Slice',
      paths: ['src'],
      tsconfig: 'tsconfig.json',
      skipScip: true,
    },
  ],
  analyzers: {
    ...DEFAULT_GRAPH_POLICY.analyzers,
    dependencyCruiser: { enabled: false, config: '.dependency-cruiser.cjs' },
    scip: { enabled: false, tool: '@sourcegraph/scip-typescript' },
    treeSitter: { enabled: false },
  },
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Repository Provenance Manifest', () => {
  it('captures git HEAD, tracked modifications, untracked files, content hashes, policy, and excludes generated outputs', async () => {
    const repo = makeTempGitRepo();
    fs.writeFileSync(path.join(repo, 'graph-policy.config.json'), JSON.stringify(TEST_POLICY, null, 2), 'utf8');

    // Tracked modification + included untracked file
    fs.writeFileSync(path.join(repo, 'src', 'a.ts'), 'export const a = 42;\n', 'utf8');
    fs.writeFileSync(path.join(repo, 'src', 'untracked.ts'), 'export const u = 99;\n', 'utf8');

    // Pre-existing generated outputs that MUST NOT enter the input snapshot
    const outDir = path.join(repo, '.tmp', 'graph-output');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'graph-sample.json'), '{"stale":true}', 'utf8');
    fs.mkdirSync(path.join(repo, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'dist', 'bundle.js'), 'console.log(1);', 'utf8');

    const result = await runExtractionPipeline({
      repoRoot: repo,
      targetId: 'sample',
      outDir,
    });

    expect(result.provenance.supportedStatus).toBe('supported');
    expect(result.provenance.git.isGitRepo).toBe(true);
    expect(result.provenance.git.headCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(result.provenance.git.dirty).toBe(true);
    expect(result.provenance.git.trackedModified).toEqual(['src/a.ts']);
    expect(result.provenance.git.includedUntracked).toEqual(['src/untracked.ts']);
    expect(result.provenance.graphArtifact).toBe('graph-sample.json');
    expect(result.provenance.graphSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.provenance.policyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(result.provenance.toolVersions.some((t) => t.analyzer === 'scip')).toBe(true);
    expect(fs.existsSync(result.provenanceArtifact)).toBe(true);

    const includedPaths = result.provenance.inputFiles.map((f) => f.path);
    expect(includedPaths).toContain('src/a.ts');
    expect(includedPaths).toContain('src/b.ts');
    expect(includedPaths).toContain('src/untracked.ts');
    expect(includedPaths.some((p) => p.includes('.tmp/') || p.startsWith('dist/'))).toBe(false);

    // Every input file carries a real SHA-256 hash
    for (const file of result.provenance.inputFiles) {
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(file.bytes).toBeGreaterThan(0);
    }

    // Re-running provenance after graph generation still excludes generated artifacts & produces identical inputDigestSha256
    const secondManifest = buildInputProvenanceManifest({
      repoRoot: repo,
      policy: TEST_POLICY,
      target: TEST_POLICY.targets[0]!,
      outDir,
    });
    expect(secondManifest.inputDigestSha256).toBe(result.provenance.inputDigestSha256);
    expect(secondManifest.inputFiles.some((f) => f.path.includes('graph-sample'))).toBe(false);

    const written = writeProvenanceArtifact({
      outDir,
      targetId: 'sample',
      manifest: secondManifest,
      primaryArtifactPath: result.primaryArtifact,
    });
    expect(written.manifest.graphSha256).toBe(result.provenance.graphSha256);
  });

  it('flags and rejects Git LFS / custom .gitattributes filter inputs', async () => {
    const repo = makeTempGitRepo();
    fs.writeFileSync(path.join(repo, 'graph-policy.config.json'), JSON.stringify(TEST_POLICY, null, 2), 'utf8');
    fs.writeFileSync(path.join(repo, '.gitattributes'), '*.ts filter=lfs diff=lfs merge=lfs -text\n', 'utf8');

    const manifest = buildInputProvenanceManifest({
      repoRoot: repo,
      policy: TEST_POLICY,
      target: TEST_POLICY.targets[0]!,
      outDir: path.join(repo, '.tmp', 'graph-output'),
    });

    expect(manifest.supportedStatus).toBe('unsupported');
    expect(manifest.git.unsupportedInputs.some((u) => u.kind === 'git-lfs')).toBe(true);

    await expect(runExtractionPipeline({ repoRoot: repo, targetId: 'sample' })).rejects.toThrow(
      UnsupportedRepositoryInputError
    );
  });

  it('flags Git LFS pointer blobs even without .gitattributes', () => {
    const repo = makeTempGitRepo();
    fs.writeFileSync(
      path.join(repo, 'src', 'blob.bin'),
      'version https://git-lfs.github.com/spec/v1\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n',
      'utf8'
    );

    const manifest = buildInputProvenanceManifest({
      repoRoot: repo,
      policy: TEST_POLICY,
      target: TEST_POLICY.targets[0]!,
      outDir: path.join(repo, '.tmp', 'graph-output'),
    });

    expect(manifest.supportedStatus).toBe('unsupported');
    expect(manifest.git.unsupportedInputs).toContainEqual(
      expect.objectContaining({ path: 'src/blob.bin', kind: 'git-lfs' })
    );
  });

  it('flags submodule gitlink entries (mode 160000) in target scope', () => {
    const repo = makeTempGitRepo();
    const subRepo = makeTempGitRepo();
    const headRev = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: subRepo, encoding: 'utf8' }).trim();

    // Stage a gitlink entry directly into index mode 160000 inside src/vendor-sub
    execFileSync('git', ['update-index', '--add', '--cacheinfo', `160000,${headRev},src/vendor-sub`], {
      cwd: repo,
      stdio: 'ignore',
    });

    const manifest = buildInputProvenanceManifest({
      repoRoot: repo,
      policy: TEST_POLICY,
      target: TEST_POLICY.targets[0]!,
      outDir: path.join(repo, '.tmp', 'graph-output'),
    });

    expect(manifest.supportedStatus).toBe('unsupported');
    expect(manifest.git.submodules.some((s) => s.path === 'src/vendor-sub')).toBe(true);
    expect(manifest.git.unsupportedInputs.some((u) => u.kind === 'submodule' && u.path === 'src/vendor-sub')).toBe(
      true
    );
  });
});
