import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { createGraphApiMiddleware, isValidTargetId, resolveSafeRepoPath } from '../apiPlugin.js';

const tempDirs: string[] = [];
const activeServers: http.Server[] = [];

function startTestServer(repoRoot: string, options?: { readOnly?: boolean }): Promise<{ baseUrl: string }> {
  const middleware = createGraphApiMiddleware(repoRoot, options);
  const server = http.createServer((req, res) => {
    void middleware(req, res, () => {
      res.statusCode = 404;
      res.end('Not Found');
    });
  });
  activeServers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function makeFixtureRepo(): { repoRoot: string; outsideRoot: string } {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-sec-'));
  tempDirs.push(base);
  const repoRoot = path.join(base, 'repo');
  const outsideRoot = path.join(base, 'outside');
  fs.mkdirSync(path.join(repoRoot, 'src'), { recursive: true });
  fs.mkdirSync(outsideRoot, { recursive: true });

  fs.writeFileSync(path.join(repoRoot, 'src', 'hello.ts'), 'export const hello = "world";\n', 'utf8');
  fs.writeFileSync(path.join(repoRoot, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}\n', 'utf8');
  fs.writeFileSync(
    path.join(repoRoot, 'graph-policy.config.json'),
    JSON.stringify(
      {
        activeTarget: 'sample',
        targets: [{ id: 'sample', label: 'Sample', paths: ['src'], tsconfig: 'tsconfig.json', skipScip: true }],
        analyzers: {
          dependencyCruiser: { enabled: false, config: '.dependency-cruiser.cjs' },
          scip: { enabled: false, tool: '@sourcegraph/scip-typescript' },
          treeSitter: { enabled: false },
          joern: { enabled: false, cpgPath: '.tmp/joern.bin' },
          codeql: { enabled: false, dbPath: '.tmp/codeql.db' },
        },
        ontology: {
          canonical: 'linkml',
          codeSchema: 'ontology/code-graph.linkml.yaml',
          shaclConstraints: 'ontology/constraints.shacl.ttl',
          nvidiaAutoOntology: { enabled: false, endpoint: '', mcpServer: '' },
        },
        storageBackend: { active: 'json-postgres', available: ['json-postgres'] },
        renderer: { active: 'cytoscape', available: ['cytoscape'], layout: 'elk' },
      },
      null,
      2
    ),
    'utf8'
  );
  fs.writeFileSync(path.join(outsideRoot, 'secret.txt'), 'TOP_SECRET_OUTSIDE_REPO', 'utf8');

  execFileSync('git', ['init'], { cwd: repoRoot, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@placid.local'], { cwd: repoRoot, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Placid Test'], { cwd: repoRoot, stdio: 'ignore' });
  execFileSync('git', ['add', '.'], { cwd: repoRoot, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: repoRoot, stdio: 'ignore' });

  return { repoRoot, outsideRoot };
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('API Security and Source Editing Protection Contracts', () => {
  it('defaults to read-only (PUT /api/file and POST /api/deps/apply return 403), while analysis artifact generation stays enabled', async () => {
    const { repoRoot } = makeFixtureRepo();
    // Default options: omit { readOnly }
    const { baseUrl } = await startTestServer(repoRoot);

    const runtimeRes = await fetch(`${baseUrl}/api/runtime`);
    expect(runtimeRes.status).toBe(200);
    const runtimeBody = (await runtimeRes.json()) as {
      readOnly: boolean;
      sourceEditingEnabled: boolean;
      artifactGenerationEnabled: boolean;
    };
    expect(runtimeBody.readOnly).toBe(true);
    expect(runtimeBody.sourceEditingEnabled).toBe(false);
    expect(runtimeBody.artifactGenerationEnabled).toBe(true);

    // Source editing blocked by default
    const putRes = await fetch(`${baseUrl}/api/file?path=src/hello.ts`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'export const hacked = true;\n' }),
    });
    expect(putRes.status).toBe(403);
    expect(fs.readFileSync(path.join(repoRoot, 'src', 'hello.ts'), 'utf8')).toContain('"world"');

    // Dep apply mutation blocked by default
    const applyRes = await fetch(`${baseUrl}/api/deps/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selections: [] }),
    });
    expect(applyRes.status).toBe(403);

    // Derived analysis artifact generation (distinct from source mutation) succeeds in .tmp/graph-output
    const extractRes = await fetch(`${baseUrl}/api/extract?target=sample`, { method: 'POST' });
    expect(extractRes.status).toBe(200);
    const extractJson = (await extractRes.json()) as {
      ok: boolean;
      primaryArtifact: string;
      provenanceArtifact: string;
    };
    expect(extractJson.ok).toBe(true);
    expect(fs.existsSync(extractJson.primaryArtifact)).toBe(true);
    expect(fs.existsSync(extractJson.provenanceArtifact)).toBe(true);
    // Source files untouched
    expect(fs.readFileSync(path.join(repoRoot, 'src', 'hello.ts'), 'utf8')).toContain('"world"');

    // Provenance endpoint returns valid manifest
    const provRes = await fetch(`${baseUrl}/api/provenance/sample`);
    expect(provRes.status).toBe(200);
  });

  it('requires explicit { readOnly: false } configuration to enable source file editing', async () => {
    const { repoRoot } = makeFixtureRepo();
    const { baseUrl } = await startTestServer(repoRoot, { readOnly: false });

    const putRes = await fetch(`${baseUrl}/api/file?path=src/hello.ts`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'export const hello = "updated";\n' }),
    });
    expect(putRes.status).toBe(200);
    expect(fs.readFileSync(path.join(repoRoot, 'src', 'hello.ts'), 'utf8')).toContain('"updated"');
  });

  it('rejects path traversal, invalid targetIds, and out-of-scope extraction parameters', async () => {
    const { repoRoot } = makeFixtureRepo();
    const { baseUrl } = await startTestServer(repoRoot, { readOnly: false });

    expect(isValidTargetId('full')).toBe(true);
    expect(isValidTargetId('../../secret')).toBe(false);

    // /api/file traversal attempts (GET and PUT)
    const getTraversal = await fetch(`${baseUrl}/api/file?path=../outside/secret.txt`);
    expect(getTraversal.status).toBe(403);

    const putTraversal = await fetch(`${baseUrl}/api/file?path=../outside/secret.txt`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'pwned' }),
    });
    expect(putTraversal.status).toBe(403);

    // /api/graph & /api/provenance & /api/extract & /api/validate-shacl targetId validation
    const graphTraversal = await fetch(`${baseUrl}/api/graph/..%2F..%2Foutside`);
    expect(graphTraversal.status).toBe(400);

    const provTraversal = await fetch(`${baseUrl}/api/provenance/..%2Foutside`);
    expect(provTraversal.status).toBe(400);

    const extractTraversal = await fetch(`${baseUrl}/api/extract?target=../outside`, { method: 'POST' });
    expect(extractTraversal.status).toBe(400);

    const shaclTraversal = await fetch(`${baseUrl}/api/validate-shacl/..%2Foutside`, { method: 'POST' });
    expect(shaclTraversal.status).toBe(400);

    // /api/extract-scip repository scope containment
    const scipTraversal = await fetch(`${baseUrl}/api/extract-scip?package=../outside`, { method: 'POST' });
    expect(scipTraversal.status).toBe(403);
  });

  it('validates canonical paths and rejects symlink escapes outside repoRoot', async () => {
    const { repoRoot, outsideRoot } = makeFixtureRepo();
    const symlinkPath = path.join(repoRoot, 'src', 'escape-link.txt');
    const outsideFile = path.join(outsideRoot, 'secret.txt');

    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideFile, symlinkPath, 'file');
      symlinkCreated = true;
    } catch {
      // Windows without Developer Mode may disallow file symlinks, try directory junction instead
      try {
        fs.symlinkSync(outsideRoot, path.join(repoRoot, 'src', 'escape-dir'), 'junction');
        symlinkCreated = true;
      } catch {
        symlinkCreated = false;
      }
    }

    if (!symlinkCreated) {
      // Fallback assertion for restricted Windows environments: direct resolveSafeRepoPath check
      const absCheck = resolveSafeRepoPath(repoRoot, outsideFile);
      expect(absCheck.ok).toBe(false);
      if (!absCheck.ok) expect(absCheck.status).toBe(403);
      return;
    }

    const escapeRel = fs.existsSync(symlinkPath) ? 'src/escape-link.txt' : 'src/escape-dir/secret.txt';
    const check = resolveSafeRepoPath(repoRoot, escapeRel);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.status).toBe(403);
      expect(check.error).toContain('Symlink target escapes');
    }

    const { baseUrl } = await startTestServer(repoRoot, { readOnly: false });
    const getRes = await fetch(`${baseUrl}/api/file?path=${encodeURIComponent(escapeRel)}`);
    expect(getRes.status).toBe(403);

    const putRes = await fetch(`${baseUrl}/api/file?path=${encodeURIComponent(escapeRel)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'overwrite-attempt' }),
    });
    expect(putRes.status).toBe(403);
    expect(fs.readFileSync(outsideFile, 'utf8')).toBe('TOP_SECRET_OUTSIDE_REPO');
  });
});
