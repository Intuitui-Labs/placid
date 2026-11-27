import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

let resolvedBasePromise: Promise<string> | null = null;

export function getCandidateSpineUrls(envUrl = process.env.PLACID_ENGINE_URL): string[] {
  const candidates: string[] = [];
  if (envUrl && envUrl.trim()) {
    candidates.push(envUrl.trim().replace(/\/$/, ''));
  }
  for (const fallback of ['http://127.0.0.1:4312', 'http://127.0.0.1:4310']) {
    if (!candidates.includes(fallback)) candidates.push(fallback);
  }
  return candidates;
}

async function isSpineHealthy(baseUrl: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${baseUrl}/api/engine/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean };
    return Boolean(body.ok);
  } catch {
    return false;
  }
}

function findPlacidPackageRoot(): string {
  let cursor = import.meta.dirname;
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(cursor, 'src', 'server-bun', 'server.ts'))) {
      return cursor;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return path.resolve(import.meta.dirname, '..', '..');
}

function spawnDetachedBunSpine(packageRoot: string, port: number): void {
  const isWin = process.platform === 'win32';
  const serverEntry = path.join(packageRoot, 'src', 'server-bun', 'server.ts');
  const env = { ...process.env, PLACID_BUN_PORT: String(port) };

  // Prefer mise if installed on host, fallback directly to bun on PATH
  const cmd = isWin ? 'cmd.exe' : 'sh';
  const args = isWin
    ? ['/c', `mise exec -- bun run "${serverEntry}" || bun run "${serverEntry}"`]
    : ['-c', `mise exec -- bun run "${serverEntry}" || bun run "${serverEntry}"`];

  const child = spawn(cmd, args, {
    cwd: packageRoot,
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

/**
 * Resolves a live Meta-Atlas Bun spine URL cleanly and auto-starts it when offline
 * (unless PLACID_NO_AUTOSTART=1). Deduplicated across concurrent calls.
 */
export async function resolveLiveSpineBaseUrl(opts: { packageRoot?: string } = {}): Promise<string> {
  const explicitEnv = process.env.PLACID_ENGINE_URL?.trim().replace(/\/$/, '');
  const candidates =
    process.env.PLACID_NO_AUTOSTART === '1' && explicitEnv ? [explicitEnv] : getCandidateSpineUrls();
  for (const url of candidates) {
    if (await isSpineHealthy(url)) {
      return url;
    }
  }

  if (process.env.PLACID_NO_AUTOSTART === '1') {
    throw new Error(`Placid Bun spine unreachable at ${candidates.join(', ')} (PLACID_NO_AUTOSTART=1).`);
  }

  if (!resolvedBasePromise) {
    resolvedBasePromise = (async () => {
      try {
        const primary = candidates[0] ?? 'http://127.0.0.1:4312';
        const parsed = new URL(primary);
        const port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
        const root = opts.packageRoot ?? findPlacidPackageRoot();
        spawnDetachedBunSpine(root, port);

        const deadline = Date.now() + 9000;
        while (Date.now() < deadline) {
          for (const url of candidates) {
            if (await isSpineHealthy(url)) return url;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
        throw new Error(`Auto-started Bun spine did not become healthy at ${primary} within 9s.`);
      } finally {
        resolvedBasePromise = null;
      }
    })();
  }

  return resolvedBasePromise;
}

export async function callSpineText(
  pathname: string,
  init?: RequestInit,
  opts?: { packageRoot?: string }
): Promise<string> {
  const baseUrl = await resolveLiveSpineBaseUrl(opts);
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Meta-Atlas Spine HTTP ${res.status}: ${text}`);
  }
  return text;
}

export async function callSpineJson<T = unknown>(
  pathname: string,
  init?: RequestInit,
  opts?: { packageRoot?: string }
): Promise<T> {
  const text = await callSpineText(pathname, init, opts);
  try {
    return JSON.parse(text) as T;
  } catch {
    return { raw: text } as T;
  }
}

export function resetSpineResolverForTests(): void {
  resolvedBasePromise = null;
}
