/**
 * Pure dependency policy & classification logic (zero host-repo assumptions).
 * Consolidates release-age guard, override updating, and candidate bucketing
 * directly inside @intuitui-labs/graph-pipeline.
 */

export interface MinimumReleaseAgeConfig {
  minimumReleaseAgeMinutes: number;
  excludePatterns: string[];
}

export interface CohortInfo {
  cohortId: string;
  cohortName: string;
  governance: string;
}

export interface WaiverInfo {
  pinnedVersion?: string;
  reason: string;
  milestone?: string;
}

export type CandidateBucket =
  | 'UNTRUSTED_PROVENANCE'
  | 'HELD_OR_SACRED'
  | 'BLOCKED_24H'
  | 'MAJOR_REVIEW'
  | 'COHORT_SYNC'
  | 'SAFE_PATCH_MINOR';

export interface CandidateClassification {
  bucket: CandidateBucket;
  safeToAutoApply: boolean;
  reason: string;
}

export function parseMinimumReleaseAgeConfig(wsYamlText: string): MinimumReleaseAgeConfig {
  let minimumReleaseAgeMinutes = 1440;
  const ageMatch = wsYamlText.match(/^minimumReleaseAge:\s*(\d+)/m);
  if (ageMatch?.[1]) minimumReleaseAgeMinutes = Number(ageMatch[1]);

  const excludePatterns: string[] = [];
  const lines = wsYamlText.split(/\r?\n/);
  let inExclude = false;
  for (const line of lines) {
    if (/^minimumReleaseAgeExclude:\s*$/.test(line.trimEnd())) {
      inExclude = true;
      continue;
    }
    if (inExclude && /^[a-zA-Z]/.test(line)) {
      inExclude = false;
      continue;
    }
    if (!inExclude) continue;
    const m = line.match(/^\s*-\s*(['"]?)([^'"#\s]+)\1/);
    if (m?.[2]) excludePatterns.push(m[2]);
  }
  return { minimumReleaseAgeMinutes, excludePatterns };
}

export function isExcludedFromReleaseAge(pkgName: string, excludePatterns: string[] = []): boolean {
  for (const pat of excludePatterns) {
    const base = pat.includes('@') && !pat.startsWith('@') ? pat.split('@')[0]! : pat;
    if (base === pkgName) return true;
    if (base.endsWith('*') && pkgName.startsWith(base.slice(0, -1))) return true;
  }
  return false;
}

export function updateWorkspaceOverrides(wsYamlText: string, pkgName: string, target: string): string {
  const lines = wsYamlText.split(/\r?\n/);
  const eol = wsYamlText.includes('\r\n') ? '\r\n' : '\n';
  let inOverrides = false;
  const escaped = pkgName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const directRe = new RegExp(`^(\\s*['"]?${escaped}['"]?\\s*:\\s*['"]?(?:npm:[^@]+@)?)([^'"\\s#]+)(['"]?.*)$`);
  const aliasRe = new RegExp(`^(\\s*['"]?[^'":\\s]+['"]?\\s*:\\s*['"]?npm:${escaped}@)([^'"\\s#]+)(['"]?.*)$`);

  return lines
    .map((line) => {
      if (/^overrides:\s*$/.test(line.trimEnd())) {
        inOverrides = true;
        return line;
      }
      if (inOverrides && /^[a-zA-Z]/.test(line)) {
        inOverrides = false;
        return line;
      }
      if (!inOverrides) return line;
      if (directRe.test(line)) return line.replace(directRe, `$1${target}$3`);
      if (aliasRe.test(line)) return line.replace(aliasRe, `$1${target}$3`);
      return line;
    })
    .join(eol);
}

export function classifyDependencyCandidate(input: {
  name: string;
  current: string;
  target: string;
  diff?: string;
  publishedAt?: string | null;
  provenanceDowngraded?: boolean;
  cohortInfo?: CohortInfo | null;
  waiver?: WaiverInfo | null;
  is24hExcluded?: boolean;
  minimumReleaseAgeMinutes?: number;
  nowMs?: number;
}): CandidateClassification {
  const {
    diff,
    publishedAt,
    provenanceDowngraded = false,
    cohortInfo = null,
    waiver = null,
    is24hExcluded = false,
    minimumReleaseAgeMinutes = 1440,
    nowMs = Date.now(),
  } = input;

  if (provenanceDowngraded) {
    return { bucket: 'UNTRUSTED_PROVENANCE', safeToAutoApply: false, reason: 'npm provenance downgraded' };
  }
  if (waiver) {
    return { bucket: 'HELD_OR_SACRED', safeToAutoApply: false, reason: waiver.reason };
  }
  if (cohortInfo?.governance === 'SACRED_INVIOLABLE') {
    return { bucket: 'HELD_OR_SACRED', safeToAutoApply: false, reason: 'Sacred pin (requires explicit approval)' };
  }
  if (publishedAt && !is24hExcluded) {
    const ageMin = (nowMs - new Date(publishedAt).getTime()) / 60000;
    if (Number.isFinite(ageMin) && ageMin < minimumReleaseAgeMinutes) {
      return {
        bucket: 'BLOCKED_24H',
        safeToAutoApply: false,
        reason: `Published ${Math.max(0, Math.round(ageMin / 60))}h ago (< ${Math.round(minimumReleaseAgeMinutes / 60)}h policy)`,
      };
    }
  }
  if (diff === 'major') {
    return { bucket: 'MAJOR_REVIEW', safeToAutoApply: false, reason: 'Major version bump' };
  }
  if (cohortInfo) {
    return { bucket: 'COHORT_SYNC', safeToAutoApply: true, reason: `Cohort: ${cohortInfo.cohortName}` };
  }
  return { bucket: 'SAFE_PATCH_MINOR', safeToAutoApply: true, reason: `Safe ${diff || 'minor/patch'} update` };
}
