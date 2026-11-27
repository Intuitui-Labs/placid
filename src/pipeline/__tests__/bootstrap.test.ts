import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bootstrapCodebasePack } from '../bootstrap.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Generalized Repo-to-Pack Bootstrapper', () => {
  it('discovers repository packages, emits clean .pack.yaml without hardcoding placid, and protects existing packs', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-boot-'));
    tempDirs.push(tmp);

    fs.mkdirSync(path.join(tmp, 'packages', 'core'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'apps', 'web'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: '@acme/monorepo' }), 'utf8');

    const res = bootstrapCodebasePack({
      packId: 'acme-core',
      targetRepoRoot: tmp,
      targetId: 'full',
    });

    expect(res.packId).toBe('acme-core');
    expect(res.discoveredPackages).toBe(2);
    expect(fs.existsSync(res.manifestPath)).toBe(true);
    expect(res.manifest.pack_kind).toBe('codebase');
    expect(res.manifest.source_graph?.package_roots).toMatchObject({
      'packages/core': 'pkg_packages_core',
      'apps/web': 'pkg_apps_web',
    });

    const yamlText = fs.readFileSync(res.manifestPath, 'utf8');
    expect(yamlText).toContain('pack_id: acme-core');
    expect(yamlText).toContain('pack_kind: codebase');
    expect(yamlText).toContain('pkg_packages_core');
    expect(yamlText).toContain('pkg_apps_web');

    expect(() =>
      bootstrapCodebasePack({
        packId: 'acme-core',
        targetRepoRoot: tmp,
      })
    ).toThrow(/already exists/);
  });
});
