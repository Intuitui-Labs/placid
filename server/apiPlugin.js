import fs from 'node:fs';
import path from 'node:path';
import { buildDependencyCapabilityIndex, loadGraphPolicy, runExtractionPipeline, runLikeC4Adapter, runScipAdapter, runShaclValidation, toRdfTurtle, UnsupportedRepositoryInputError, } from '../src/pipeline/index.js';
import { applyDependencyUpgrades, planDependencyUpgrades, scanRepositoryDependencies, } from '../src/pipeline/deps/index.js';
const ontologyDir = path.resolve(import.meta.dirname, '..', 'ontology');
const TARGET_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export function isValidTargetId(targetId) {
    return TARGET_ID_REGEX.test(targetId);
}
export function isWithinCanonicalRoot(canonicalRoot, candidatePath) {
    const normRoot = path.resolve(canonicalRoot);
    const normCandidate = path.resolve(candidatePath);
    const lowerRoot = process.platform === 'win32' ? normRoot.toLowerCase() : normRoot;
    const lowerCandidate = process.platform === 'win32' ? normCandidate.toLowerCase() : normCandidate;
    if (lowerCandidate === lowerRoot)
        return true;
    const prefix = lowerRoot.endsWith(path.sep) ? lowerRoot : lowerRoot + path.sep;
    return lowerCandidate.startsWith(prefix);
}
export function resolveSafeRepoPath(repoRoot, relPath, opts = {}) {
    if (relPath.includes('\0')) {
        return { ok: false, status: 400, error: 'Invalid null byte in path' };
    }
    const trimmed = relPath.trim();
    if (!trimmed && !opts.allowRoot) {
        return { ok: false, status: 400, error: 'Missing path parameter' };
    }
    if (trimmed && (path.isAbsolute(trimmed) || trimmed.startsWith('\\\\') || /^[a-zA-Z]:/.test(trimmed))) {
        return { ok: false, status: 403, error: 'Absolute paths outside repository scope are forbidden' };
    }
    const canonicalRoot = fs.existsSync(repoRoot) ? fs.realpathSync(path.resolve(repoRoot)) : path.resolve(repoRoot);
    const lexicalPath = trimmed ? path.resolve(canonicalRoot, trimmed) : canonicalRoot;
    if (!isWithinCanonicalRoot(canonicalRoot, lexicalPath)) {
        return { ok: false, status: 403, error: `Path escapes configured repository scope: ${relPath}` };
    }
    if (!opts.allowRoot && lexicalPath === canonicalRoot) {
        return { ok: false, status: 400, error: 'Repository root is not a valid file target' };
    }
    if (!fs.existsSync(lexicalPath)) {
        return { ok: false, status: 404, error: `Path not found: ${relPath}` };
    }
    const realTarget = fs.realpathSync(lexicalPath);
    if (!isWithinCanonicalRoot(canonicalRoot, realTarget)) {
        return {
            ok: false,
            status: 403,
            error: `Symlink target escapes configured repository scope: ${relPath}`,
        };
    }
    const stat = fs.statSync(realTarget);
    if (!opts.allowDirectory && stat.isDirectory()) {
        return { ok: false, status: 404, error: `Target is a directory, not a file: ${relPath}` };
    }
    return { ok: true, absPath: realTarget, canonicalRoot };
}
let cachedDepsIndex = null;
let cachedDepsScan = null;
const SCAN_CACHE_TTL_MS = 10 * 60 * 1000;
const applyJobs = new Map();
async function readJsonBody(req) {
    const chunks = [];
    for await (const chunk of req)
        chunks.push(Buffer.from(chunk));
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
export function createGraphApiMiddleware(repoRoot, options = {}) {
    const readOnly = options.readOnly ?? true;
    return async (req, res, next) => {
        const url = req.url ?? '';
        if (url === '/api/runtime' && req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
                repoRoot,
                readOnly,
                sourceEditingEnabled: !readOnly,
                artifactGenerationEnabled: true,
            }));
            return;
        }
        if (url.startsWith('/api/deps/scan') && req.method === 'GET') {
            const parsedUrl = new URL(url, 'http://localhost');
            const refresh = parsedUrl.searchParams.get('refresh') === '1';
            if (!refresh && cachedDepsScan && cachedDepsScan.repoRoot === repoRoot && Date.now() - cachedDepsScan.ts < SCAN_CACHE_TTL_MS) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(cachedDepsScan.data));
                return;
            }
            try {
                const data = await scanRepositoryDependencies({ repoRoot, includePrerelease: true });
                cachedDepsScan = { repoRoot, data, ts: Date.now() };
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
            }
            catch (err) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        if (url === '/api/deps/plan' && req.method === 'POST') {
            try {
                const body = await readJsonBody(req);
                const plan = planDependencyUpgrades({
                    repoRoot,
                    selections: body.selections ?? [],
                    exclude24h: body.exclude24h ?? [],
                });
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(plan));
            }
            catch (err) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        if (url === '/api/deps/apply' && req.method === 'POST') {
            if (readOnly) {
                res.statusCode = 403;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Dependency apply is disabled in read-only mode (set GRAPH_ALLOW_MUTATIONS=true to enable).' }));
                return;
            }
            try {
                const body = await readJsonBody(req);
                const jobId = `job_${Date.now()}`;
                const job = { id: jobId, status: 'running', currentStep: 'Queued', ok: null, logs: [] };
                applyJobs.set(jobId, job);
                void applyDependencyUpgrades({
                    repoRoot,
                    selections: body.selections ?? [],
                    exclude24h: body.exclude24h ?? [],
                    onProgress: (ev) => {
                        if (ev.step)
                            job.currentStep = `${ev.step} (${ev.status})`;
                        if (ev.log)
                            job.logs.push(ev.log);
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
                res.statusCode = 202;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ jobId }));
            }
            catch (err) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        if (url.startsWith('/api/deps/job') && req.method === 'GET') {
            const parsedUrl = new URL(url, 'http://localhost');
            const jobId = parsedUrl.searchParams.get('id') ?? '';
            const job = applyJobs.get(jobId);
            if (!job) {
                res.statusCode = 404;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Job not found' }));
                return;
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ...job, logs: job.logs.slice(-120).join('') }));
            return;
        }
        if (url === '/api/policy' && req.method === 'GET') {
            const policy = loadGraphPolicy(repoRoot);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(policy));
            return;
        }
        if (url.startsWith('/api/graph/') && req.method === 'GET') {
            const targetId = url.replace('/api/graph/', '').split('?')[0] ?? '';
            if (!isValidTargetId(targetId)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Invalid targetId "${targetId}".` }));
                return;
            }
            const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.json`);
            if (fs.existsSync(jsonPath)) {
                res.setHeader('Content-Type', 'application/json');
                res.end(fs.readFileSync(jsonPath, 'utf8'));
                return;
            }
            res.statusCode = 404;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: `No extracted graph found for "${targetId}". Click Re-Extract.` }));
            return;
        }
        if (url.startsWith('/api/provenance/') && req.method === 'GET') {
            const targetId = url.replace('/api/provenance/', '').split('?')[0] ?? '';
            if (!isValidTargetId(targetId)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Invalid targetId "${targetId}".` }));
                return;
            }
            const provPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.provenance.json`);
            if (fs.existsSync(provPath)) {
                res.setHeader('Content-Type', 'application/json');
                res.end(fs.readFileSync(provPath, 'utf8'));
                return;
            }
            res.statusCode = 404;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: `No provenance manifest found for "${targetId}".` }));
            return;
        }
        if (url.startsWith('/api/extract?') || (url === '/api/extract' && req.method === 'POST')) {
            if (req.method === 'POST') {
                const parsedUrl = new URL(url, 'http://localhost');
                const targetId = parsedUrl.searchParams.get('target') ?? undefined;
                if (targetId !== undefined && !isValidTargetId(targetId)) {
                    res.statusCode = 400;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ error: `Invalid targetId "${targetId}".` }));
                    return;
                }
                try {
                    const { doc, primaryArtifact, provenanceArtifact, provenance } = await runExtractionPipeline({
                        repoRoot,
                        targetId,
                        runShacl: false,
                    });
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({
                        ok: true,
                        targetId: doc.target_id,
                        doc,
                        primaryArtifact,
                        provenanceArtifact,
                        provenance,
                    }));
                }
                catch (err) {
                    res.statusCode = err instanceof UnsupportedRepositoryInputError ? 422 : 500;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
                }
                return;
            }
        }
        if (url.startsWith('/api/validate-shacl/') && req.method === 'POST') {
            const targetId = url.replace('/api/validate-shacl/', '').split('?')[0] ?? '';
            if (!isValidTargetId(targetId)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Invalid targetId "${targetId}".` }));
                return;
            }
            const jsonPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.json`);
            const ttlPath = path.join(repoRoot, '.tmp', 'graph-output', `graph-${targetId}.ttl`);
            const shaclPath = path.join(ontologyDir, 'constraints.shacl.ttl');
            if (!fs.existsSync(jsonPath)) {
                res.statusCode = 404;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Extract "${targetId}" first.` }));
                return;
            }
            const doc = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
            fs.writeFileSync(ttlPath, toRdfTurtle(doc), 'utf8');
            const result = runShaclValidation({ shaclPath, dataTurtlePath: ttlPath });
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result));
            return;
        }
        if (url === '/api/ontology-docs' && req.method === 'GET') {
            const docsPath = path.join(ontologyDir, 'docs', 'index.html');
            if (fs.existsSync(docsPath)) {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.end(fs.readFileSync(docsPath, 'utf8'));
                return;
            }
            res.statusCode = 404;
            res.end('Ontology docs not generated yet. Run ontology:generate.');
            return;
        }
        if (url === '/api/ontology/owl' && req.method === 'GET') {
            const owlPath = path.join(ontologyDir, 'code-graph.owl.ttl');
            if (fs.existsSync(owlPath)) {
                res.setHeader('Content-Type', 'text/turtle; charset=utf-8');
                res.end(fs.readFileSync(owlPath, 'utf8'));
                return;
            }
            res.statusCode = 404;
            res.end('OWL file not found.');
            return;
        }
        if (url.startsWith('/api/file') && req.method === 'GET') {
            const parsedUrl = new URL(url, 'http://localhost');
            const relPath = parsedUrl.searchParams.get('path') ?? '';
            const check = resolveSafeRepoPath(repoRoot, relPath);
            if (!check.ok) {
                res.statusCode = check.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: check.error }));
                return;
            }
            const content = fs.readFileSync(check.absPath, 'utf8');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ path: relPath, content, lineCount: content.split('\n').length }));
            return;
        }
        if (url.startsWith('/api/file') && req.method === 'PUT') {
            if (readOnly) {
                res.statusCode = 403;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({
                    error: 'Source file editing is disabled in read-only mode (analysis artifact generation remains enabled; set GRAPH_ALLOW_FILE_WRITE=true to enable source mutations).',
                }));
                return;
            }
            const parsedUrl = new URL(url, 'http://localhost');
            const relPath = parsedUrl.searchParams.get('path') ?? '';
            const check = resolveSafeRepoPath(repoRoot, relPath);
            if (!check.ok) {
                res.statusCode = check.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: check.error }));
                return;
            }
            const chunks = [];
            for await (const chunk of req)
                chunks.push(Buffer.from(chunk));
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (typeof body.content !== 'string') {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Missing content string' }));
                return;
            }
            fs.writeFileSync(check.absPath, body.content, 'utf8');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ saved: true, path: relPath, lineCount: body.content.split('\n').length }));
            return;
        }
        if (url === '/api/system-c4' && req.method === 'GET') {
            try {
                const c4 = runLikeC4Adapter(repoRoot);
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(c4));
            }
            catch (err) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        if (url.startsWith('/api/extract-scip') && req.method === 'POST') {
            const parsedUrl = new URL(url, 'http://localhost');
            const pkgPath = parsedUrl.searchParams.get('package') ?? 'src';
            const pkgCheck = resolveSafeRepoPath(repoRoot, pkgPath, { allowRoot: true, allowDirectory: true });
            if (!pkgCheck.ok) {
                res.statusCode = pkgCheck.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: pkgCheck.error }));
                return;
            }
            const scopedRel = path.relative(pkgCheck.canonicalRoot, pkgCheck.absPath).replace(/\\/g, '/') || '.';
            const tsconfigPath = path.posix.join(scopedRel, 'tsconfig.json');
            try {
                const scipRes = runScipAdapter({
                    repoRoot: pkgCheck.canonicalRoot,
                    targetPaths: scopedRel === '.' ? [] : [scopedRel],
                    tsconfigPath,
                });
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(scipRes));
            }
            catch (err) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        if (url === '/api/deps-capabilities' && req.method === 'GET') {
            if (!cachedDepsIndex) {
                cachedDepsIndex = buildDependencyCapabilityIndex(repoRoot);
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(cachedDepsIndex));
            return;
        }
        next();
    };
}
export function graphApiPlugin(repoRoot, options = {}) {
    const middleware = createGraphApiMiddleware(repoRoot, options);
    return {
        name: 'polymath-graph-api',
        configureServer(server) {
            server.middlewares.use(middleware);
        },
    };
}
