import fs from 'node:fs';
import path from 'node:path';
import {
  buildDependencyCapabilityIndex,
  loadGraphPolicy,
  runExtractionPipeline,
  runLikeC4Adapter,
  runScipAdapter,
  runShaclValidation,
  toRdfTurtle,
  UnsupportedRepositoryInputError,
  type CodeGraphDocument,
  type DependencyCapabilityIndex,
} from './index.js';
import {
  applyDependencyUpgrades,
  planDependencyUpgrades,
  scanRepositoryDependencies,
  type DependencyScanReport,
  type UpgradeSelection,
} from './deps/index.js';
import { isValidTargetId, resolveSafeRepoPath } from './repoSecurity.js';

export interface RepoHandlerResponse {
  status: number;
  contentType: string;
  body: string;
}

export interface RepoHandlerContext {
  repoRoot: string;
  readOnly: boolean;
  ontologyDir?: string;
}

function jsonReply(data: unknown, status = 200): RepoHandlerResponse {
  return { status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(data) };
}

function textReply(body: string, contentType: string, status = 200): RepoHandlerResponse {
  return { status, contentType, body };
}

/**
 * Runtime-agnostic CodeGraph / Deps / Safe-File API dispatcher shared identically
 * between Node Vite/middleware (server/apiPlugin.ts) and the unified Bun server.
 */
export function createRepoApiDispatcher(ctx: RepoHandlerContext) {
  const repoRoot = path.resolve(ctx.repoRoot);
  const readOnly = ctx.readOnly;
  const ontologyDir = ctx.ontologyDir ?? path.resolve(import.meta.dirname, '..', '..', 'ontology');

  let cachedDepsIndex: DependencyCapabilityIndex | null = null;
  let cachedDepsScan: { repoRoot: string; data: DependencyScanReport; ts: number } | null = null;
  const SCAN_CACHE_TTL_MS = 10 * 60 * 1000;
  const applyJobs = new Map<
    string,
    { id: string; status: 'running' | 'passed' | 'failed'; currentStep: string; ok: boolean | null; failedStep?: string; logs: string[] }
  >();

  return async (req: {
    method: string;
    pathname: string;
    searchParams: URLSearchParams;
    readBody: () => Promise<string>;
  }): Promise<RepoHandlerResponse | null> => {
    const { method, pathname, searchParams } = req;

    if (pathname === '/api/runtime' && method === 'GET') {
      return jsonReply({
        repoRoot,
        readOnly,
        sourceEditingEnabled: !readOnly,
        artifactGenerationEnabled: true,
      });
    }

    if (pathname === '/api/deps/scan' && method === 'GET') {
      const refresh = searchParams.get('refresh') === '1';
      if (!refresh && cachedDepsScan && cachedDepsScan.repoRoot === repoRoot && Date.now() - cachedDepsScan.ts < SCAN_CACHE_TTL_MS) {
        return jsonReply(cachedDepsScan.data);
      }
      try {
        const data = await scanRepositoryDependencies({ repoRoot, includePrerelease: true });
        cachedDepsScan = { repoRoot, data, ts: Date.now() };
        return jsonReply(data);
      } catch (err) {
        return jsonReply({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (pathname === '/api/deps/plan' && method === 'POST') {
      try {
        const body = JSON.parse((await req.readBody()) || '{}') as { selections?: UpgradeSelection[]; exclude24h?: string[] };
        return jsonReply(
          planDependencyUpgrades({
            repoRoot,
            selections: body.selections ?? [],
            exclude24h: body.exclude24h ?? [],
          })
        );
      } catch (err) {
        return jsonReply({ error: err instanceof Error ? err.message : String(err) }, 400);
      }
    }

    if (pathname === '/api/deps/apply' && method === 'POST') {
      if (readOnly) {
        return jsonReply(
          { error: 'Dependency apply is disabled in read-only mode (set GRAPH_ALLOW_MUTATIONS=true to enable).' },
          403
        );
      }
      try {
        const body = JSON.parse((await req.readBody()) || '{}') as { selections?: UpgradeSelection[]; exclude24h?: string[] };
        const jobId = `job_${Date.now()}`;
        const job: {
          id: string;
          status: 'running' | 'passed' | 'failed';
          currentStep: string;
          ok: boolean | null;
          failedStep?: string;
          logs: string[];
        } = { id: jobId, status: 'running', currentStep: 'Queued', ok: null, logs: [] };
        applyJobs.set(jobId, job);

        void applyDependencyUpgrades({
          repoRoot,
          selections: body.selections ?? [],
          exclude24h: body.exclude24h ?? [],
          onProgress: (ev) => {
            if (ev.step) job.currentStep = `${ev.step} (${ev.status})`;
            if (ev.log) job.logs.push(ev.log);
          },
        })
          .then((result) => {
            job.status = result.ok ? 'passed' : 'failed';
            job.ok = result.ok;
            job.failedStep = result.failedStep;
            cachedDepsScan = null;
            cachedDepsIndex = null;
          })
          .catch((err) => {
            job.status = 'failed';
            job.ok = false;
            job.logs.push(err instanceof Error ? err.message : String(err));
          });

        return jsonReply({ jobId }, 202);
      } catch (err) {
        return jsonReply({ error: err instanceof Error ? err.message : String(err) }, 400);
      }
    }

    if (pathname === '/api/deps/job' && method === 'GET') {
      const jobId = searchParams.get('id') ?? '';
      const job = applyJobs.get(jobId);
      if (!job) return jsonReply({ error: 'Job not found' }, 404);
      return jsonReply({ ...job, logs: job.logs.slice(-120).join('') });
    }

    if (pathname === '/api/policy' && method === 'GET') {
      return jsonReply(loadGraphPolicy(repoRoot));
    }

    if (pathname.startsWith('/api/graph/') && method === 'GET') {
      const targetId = pathname.slice('/api/graph/'.length);
      if (!isValidTargetId(targetId)) {
        return jsonReply({ error: `Invalid targetId "${targetId}".` }, 400);
      }
      const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.json`);
      if (fs.existsSync(jsonPath)) {
        return textReply(fs.readFileSync(jsonPath, 'utf8'), 'application/json; charset=utf-8');
      }
      return jsonReply({ error: `No extracted graph found for "${targetId}". Click Re-Extract.` }, 404);
    }

    if (pathname.startsWith('/api/provenance/') && method === 'GET') {
      const targetId = pathname.slice('/api/provenance/'.length);
      if (!isValidTargetId(targetId)) {
        return jsonReply({ error: `Invalid targetId "${targetId}".` }, 400);
      }
      const provPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.provenance.json`);
      if (fs.existsSync(provPath)) {
        return textReply(fs.readFileSync(provPath, 'utf8'), 'application/json; charset=utf-8');
      }
      return jsonReply({ error: `No provenance manifest found for "${targetId}".` }, 404);
    }

    if (pathname === '/api/extract' && method === 'POST') {
      const targetId = searchParams.get('target') ?? undefined;
      if (targetId !== undefined && !isValidTargetId(targetId)) {
        return jsonReply({ error: `Invalid targetId "${targetId}".` }, 400);
      }
      try {
        const { doc, primaryArtifact, provenanceArtifact, provenance } = await runExtractionPipeline({
          repoRoot,
          targetId,
          runShacl: false,
        });
        return jsonReply({
          ok: true,
          targetId: doc.target_id,
          doc,
          primaryArtifact,
          provenanceArtifact,
          provenance,
        });
      } catch (err) {
        return jsonReply(
          { error: err instanceof Error ? err.message : String(err) },
          err instanceof UnsupportedRepositoryInputError ? 422 : 500
        );
      }
    }

    if (pathname.startsWith('/api/validate-shacl/') && method === 'POST') {
      const targetId = pathname.slice('/api/validate-shacl/'.length);
      if (!isValidTargetId(targetId)) {
        return jsonReply({ error: `Invalid targetId "${targetId}".` }, 400);
      }
      const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.json`);
      const ttlPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.ttl`);
      const shaclPath = path.join(ontologyDir, 'constraints.shacl.ttl');
      if (!fs.existsSync(jsonPath)) {
        return jsonReply({ error: `Extract "${targetId}" first.` }, 404);
      }
      const doc = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as CodeGraphDocument;
      fs.writeFileSync(ttlPath, toRdfTurtle(doc), 'utf8');
      return jsonReply(runShaclValidation({ shaclPath, dataTurtlePath: ttlPath }));
    }

    if (pathname === '/api/ontology-docs' && method === 'GET') {
      const docsPath = path.join(ontologyDir, 'docs', 'index.html');
      if (fs.existsSync(docsPath)) {
        return textReply(fs.readFileSync(docsPath, 'utf8'), 'text/html; charset=utf-8');
      }
      return textReply('Ontology docs not generated yet. Run ontology:generate.', 'text/plain; charset=utf-8', 404);
    }

    if (pathname === '/api/ontology/owl' && method === 'GET') {
      const owlPath = path.join(ontologyDir, 'code-graph.owl.ttl');
      if (fs.existsSync(owlPath)) {
        return textReply(fs.readFileSync(owlPath, 'utf8'), 'text/turtle; charset=utf-8');
      }
      return textReply('OWL file not found.', 'text/plain; charset=utf-8', 404);
    }

    if (pathname === '/api/file' && method === 'GET') {
      const relPath = searchParams.get('path') ?? '';
      const check = resolveSafeRepoPath(repoRoot, relPath);
      if (!check.ok) {
        return jsonReply({ error: check.error }, check.status);
      }
      const content = fs.readFileSync(check.absPath, 'utf8');
      return jsonReply({ path: relPath, content, lineCount: content.split('\n').length });
    }

    if (pathname === '/api/file' && method === 'PUT') {
      if (readOnly) {
        return jsonReply(
          {
            error:
              'Source file editing is disabled in read-only mode (analysis artifact generation remains enabled; set GRAPH_ALLOW_FILE_WRITE=true to enable source mutations).',
          },
          403
        );
      }
      const relPath = searchParams.get('path') ?? '';
      const check = resolveSafeRepoPath(repoRoot, relPath);
      if (!check.ok) {
        return jsonReply({ error: check.error }, check.status);
      }
      const body = JSON.parse((await req.readBody()) || '{}') as { content?: string };
      if (typeof body.content !== 'string') {
        return jsonReply({ error: 'Missing content string' }, 400);
      }
      fs.writeFileSync(check.absPath, body.content, 'utf8');
      return jsonReply({ saved: true, path: relPath, lineCount: body.content.split('\n').length });
    }

    if (pathname === '/api/system-c4' && method === 'GET') {
      try {
        return jsonReply(runLikeC4Adapter(repoRoot));
      } catch (err) {
        return jsonReply({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (pathname === '/api/extract-scip' && method === 'POST') {
      const pkgPath = searchParams.get('package') ?? 'src';
      const pkgCheck = resolveSafeRepoPath(repoRoot, pkgPath, { allowRoot: true, allowDirectory: true });
      if (!pkgCheck.ok) {
        return jsonReply({ error: pkgCheck.error }, pkgCheck.status);
      }
      const scopedRel = path.relative(pkgCheck.canonicalRoot, pkgCheck.absPath).replace(/\\/g, '/') || '.';
      const tsconfigPath = path.posix.join(scopedRel, 'tsconfig.json');
      try {
        return jsonReply(
          runScipAdapter({
            repoRoot: pkgCheck.canonicalRoot,
            targetPaths: scopedRel === '.' ? [] : [scopedRel],
            tsconfigPath,
          })
        );
      } catch (err) {
        return jsonReply({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (pathname === '/api/deps-capabilities' && method === 'GET') {
      if (!cachedDepsIndex) {
        cachedDepsIndex = buildDependencyCapabilityIndex(repoRoot);
      }
      return jsonReply(cachedDepsIndex);
    }

    return null;
  };
}
