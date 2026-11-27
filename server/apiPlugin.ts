import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createRepoApiDispatcher } from '../src/pipeline/repoHandlers.js';
import { isValidTargetId, isWithinCanonicalRoot, resolveSafeRepoPath } from '../src/pipeline/repoSecurity.js';

export { isValidTargetId, isWithinCanonicalRoot, resolveSafeRepoPath, type SafePathResult } from '../src/pipeline/repoSecurity.js';

export interface GraphApiPluginOptions {
  readOnly?: boolean;
}

async function readNodeBodyText(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Node/Connect middleware adapter delegating to shared framework-agnostic repoHandlers.
 * Preserved cleanly for Vite dev middleware and Node Vitest security suite (`apiSecurity.test.ts`).
 */
export function createGraphApiMiddleware(repoRoot: string, options: GraphApiPluginOptions = {}) {
  const readOnly = options.readOnly ?? true;
  const dispatch = createRepoApiDispatcher({ repoRoot, readOnly });

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '/';
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const result = await dispatch({
      method: (req.method ?? 'GET').toUpperCase(),
      pathname: parsedUrl.pathname,
      searchParams: parsedUrl.searchParams,
      readBody: () => readNodeBodyText(req),
    });

    if (!result) {
      next();
      return;
    }

    res.statusCode = result.status;
    res.setHeader('Content-Type', result.contentType);
    res.end(result.body);
  };
}

export function graphApiPlugin(repoRoot: string, options: GraphApiPluginOptions = {}): Plugin {
  const middleware = createGraphApiMiddleware(repoRoot, options);
  return {
    name: 'polymath-graph-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
