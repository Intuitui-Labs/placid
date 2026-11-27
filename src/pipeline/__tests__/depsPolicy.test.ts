import { describe, expect, it } from 'vitest';
import {
  classifyDependencyCandidate,
  isExcludedFromReleaseAge,
  parseMinimumReleaseAgeConfig,
  updateWorkspaceOverrides,
} from '../deps/depsPolicy.js';

describe('graph-pipeline/deps policy', () => {
  it('parses minimumReleaseAge and exclude patterns', () => {
    const cfg = parseMinimumReleaseAgeConfig(
      "minimumReleaseAge: 1440\nminimumReleaseAgeExclude:\n  - 'react-native-skia'\n  - '@expo/*'\n"
    );
    expect(cfg.minimumReleaseAgeMinutes).toBe(1440);
    expect(isExcludedFromReleaseAge('@expo/ui', cfg.excludePatterns)).toBe(true);
    expect(isExcludedFromReleaseAge('zod', cfg.excludePatterns)).toBe(false);
  });

  it('classifies candidates without host repo coupling', () => {
    const now = Date.parse('2026-11-25T12:00:00Z');
    expect(
      classifyDependencyCandidate({ name: 'aislop', current: '0.22.2', target: '0.23.0', provenanceDowngraded: true }).bucket
    ).toBe('UNTRUSTED_PROVENANCE');
    expect(
      classifyDependencyCandidate({
        name: '@biomejs/biome',
        current: '2.6.8',
        target: '2.6.9',
        publishedAt: '2026-11-25T06:00:00Z',
        nowMs: now,
      }).bucket
    ).toBe('BLOCKED_24H');
    expect(
      classifyDependencyCandidate({ name: 'fallow', current: '3.45.0', target: '3.48.0', diff: 'minor', nowMs: now }).bucket
    ).toBe('SAFE_PATCH_MINOR');
  });

  it('updates overrides without touching allowBuilds', () => {
    const yaml = "overrides:\n  'react-native-skia': '^3.11.0'\nallowBuilds:\n  'react-native-skia': true";
    const out = updateWorkspaceOverrides(yaml, 'react-native-skia', '^3.13.1');
    expect(out).toContain("'react-native-skia': '^3.13.1'");
    expect(out).toContain("'react-native-skia': true");
  });
});
