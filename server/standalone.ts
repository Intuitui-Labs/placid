import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createGraphApiMiddleware } from './apiPlugin.js';

const distDir = path.resolve(import.meta.dirname, '..', 'dist');
const targetRepoRoot = path.resolve(process.env.GRAPH_TARGET_REPO ?? path.resolve(import.meta.dirname, '..'));
const allowMutations = process.env.GRAPH_ALLOW_MUTATIONS === 'true' || process.env.GRAPH_ALLOW_FILE_WRITE === 'true';
const port = Number(process.env.PORT ?? 4310);
const bunEngineUrl = process.env.PLACID_ENGINE_URL ?? 'http://127.0.0.1:4312';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const apiMiddleware = createGraphApiMiddleware(targetRepoRoot, { readOnly: !allowMutations });

function shouldProxyToBun(pathname: string): boolean {
  return (
    pathname.startsWith('/api/engine') ||
    pathname.startsWith('/api/sparql') ||
    pathname.startsWith('/api/events') ||
    pathname === '/api/ontology/pack-ttl' ||
    pathname === '/api/ontology/shacl' ||
    pathname === '/api/ontology/entity-ttl'
  );
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url ?? '/', `http://localhost:${port}`);
  if (shouldProxyToBun(reqUrl.pathname)) {
    const upstream = new URL(reqUrl.pathname + reqUrl.search, bunEngineUrl);
    const proxyReq = http.request(
      upstream,
      { method: req.method, headers: { ...req.headers, host: upstream.host } },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
      }
      res.end(JSON.stringify({ error: `Bun engine unavailable at ${bunEngineUrl}: ${err.message}` }));
    });
    req.pipe(proxyReq);
    return;
  }

  apiMiddleware(req, res, () => {
    const pathname = reqUrl.pathname;
    const rel = pathname === '/' ? '/index.html' : pathname;
    const abs = path.resolve(distDir, `.${rel}`);
    const safeFile =
      abs.startsWith(distDir) && fs.existsSync(abs) && !fs.statSync(abs).isDirectory()
        ? abs
        : path.join(distDir, 'index.html');

    if (!fs.existsSync(safeFile)) {
      res.statusCode = 404;
      res.end('Build graph-viewer first (pnpm --filter @intuitui-labs/placid build).');
      return;
    }
    const ext = path.extname(safeFile).toLowerCase();
    res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
    fs.createReadStream(safeFile).pipe(res);
  });
});

server.listen(port, () => {
  console.log(
    `[placid-observatory] Standalone server at http://localhost:${port}/ (repo=${targetRepoRoot}, bunEngine=${bunEngineUrl}, readOnly=${!allowMutations})`
  );
});
