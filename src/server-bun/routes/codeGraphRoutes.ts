import { createRepoApiDispatcher } from '../../pipeline/repoHandlers.js';
import { CORS_HEADERS } from '../httpHelpers.js';

export function createBunCodeGraphHandler(repoRoot: string, opts: { readOnly?: boolean } = {}) {
  const allowEnv = process.env.GRAPH_ALLOW_MUTATIONS === 'true' || process.env.GRAPH_ALLOW_FILE_WRITE === 'true';
  const readOnly = opts.readOnly ?? !allowEnv;
  const dispatch = createRepoApiDispatcher({ repoRoot, readOnly });

  return async (req: Request, url: URL): Promise<Response | null> => {
    const res = await dispatch({
      method: req.method.toUpperCase(),
      pathname: url.pathname,
      searchParams: url.searchParams,
      readBody: () => req.text(),
    });
    if (!res) return null;
    return new Response(res.body, {
      status: res.status,
      headers: {
        'Content-Type': res.contentType,
        ...CORS_HEADERS,
      },
    });
  };
}
