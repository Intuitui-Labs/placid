import fs from 'node:fs';
import path from 'node:path';

const TARGET_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function isValidTargetId(targetId: string): boolean {
  return TARGET_ID_REGEX.test(targetId);
}

export function isWithinCanonicalRoot(canonicalRoot: string, candidatePath: string): boolean {
  const normRoot = path.resolve(canonicalRoot);
  const normCandidate = path.resolve(candidatePath);
  const lowerRoot = process.platform === 'win32' ? normRoot.toLowerCase() : normRoot;
  const lowerCandidate = process.platform === 'win32' ? normCandidate.toLowerCase() : normCandidate;
  if (lowerCandidate === lowerRoot) return true;
  const prefix = lowerRoot.endsWith(path.sep) ? lowerRoot : lowerRoot + path.sep;
  return lowerCandidate.startsWith(prefix);
}

export type SafePathResult =
  | { ok: true; absPath: string; canonicalRoot: string }
  | { ok: false; status: 400 | 403 | 404; error: string };

export function resolveSafeRepoPath(
  repoRoot: string,
  relPath: string,
  opts: { allowRoot?: boolean; allowDirectory?: boolean } = {}
): SafePathResult {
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
