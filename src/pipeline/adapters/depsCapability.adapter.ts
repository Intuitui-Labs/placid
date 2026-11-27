import fs from 'node:fs';
import path from 'node:path';
import { loadRnTerrainMap, type RnTerrainPackageInfo } from './rnTerrain.adapter.js';

export interface DependencyCapabilityItem {
  name: string;
  versions: string[];
  declaredIn: string[];
  usedSymbols: string[];
  consumerFiles: string[];
  rnTerrain?: RnTerrainPackageInfo;
}

export interface DependencyCapabilityIndex {
  generatedAt: string;
  totalDeps: number;
  items: DependencyCapabilityItem[];
}

function listWorkspaceManifests(repoRoot: string): Array<{ pkgName: string; manifestPath: string }> {
  const out: Array<{ pkgName: string; manifestPath: string }> = [];
  const rootPkg = path.join(repoRoot, 'package.json');
  if (fs.existsSync(rootPkg)) out.push({ pkgName: 'root', manifestPath: rootPkg });

  for (const parent of ['packages', 'apps']) {
    const dir = path.join(repoRoot, parent);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const manifestPath = path.join(dir, entry.name, 'package.json');
      if (fs.existsSync(manifestPath)) {
        out.push({ pkgName: `${parent}/${entry.name}`, manifestPath });
      }
    }
  }
  return out;
}

function collectSourceFiles(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name.startsWith('dist') ||
        entry.name === 'build' ||
        entry.name.startsWith('.') ||
        entry.name === 'android' ||
        entry.name === 'ios' ||
        entry.name === 'output' ||
        entry.name === 'public' ||
        entry.name === 'runtime-fixtures' ||
        entry.name === 'coverage'
      ) {
        continue;
      }
      collectSourceFiles(path.join(dir, entry.name), out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(path.join(dir, entry.name));
    }
  }
}

const VALID_PKG_RE = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;

function toPackageRoot(specifier: string): string | null {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/') || specifier.startsWith('#')) {
    return null;
  }
  if (specifier.startsWith('node:') || specifier.startsWith('astro:') || specifier.startsWith('http')) {
    return null;
  }
  let root: string;
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    root = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  } else {
    root = specifier.split('/')[0] ?? specifier;
  }
  return VALID_PKG_RE.test(root) ? root : null;
}

const IMPORT_RE = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;

function extractImportedSymbols(clause: string): string[] {
  const symbols: string[] = [];
  const braceMatch = clause.match(/\{([\s\S]*?)\}/);
  if (braceMatch?.[1]) {
    for (const part of braceMatch[1].split(',')) {
      const cleaned = part.replace(/^type\s+/, '').trim().split(/\s+as\s+/)[0]?.trim();
      if (cleaned && /^[A-Za-z_$][\w$]*$/.test(cleaned) && cleaned.length <= 48) {
        symbols.push(cleaned);
      }
    }
  }
  const withoutBraces = clause.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
  if (withoutBraces && withoutBraces.length <= 48 && /^(\*\s+as\s+[A-Za-z_$][\w$]*|[A-Za-z_$][\w$]*)$/.test(withoutBraces)) {
    symbols.push(withoutBraces);
  }
  return symbols;
}

/**
 * Scans workspace package.json manifests and actual TypeScript/JS imports to build
 * a Dependency & Capability Index (versions, declared locations, used symbols, consumer files).
 */
export function buildDependencyCapabilityIndex(
  repoRoot: string,
  scanSubdirs: string[] = ['src', 'services', 'packages', 'apps']
): DependencyCapabilityIndex {
  const depMap = new Map<
    string,
    {
      versions: Set<string>;
      declaredIn: Set<string>;
      usedSymbols: Set<string>;
      consumerFiles: Set<string>;
    }
  >();

  const ensure = (name: string) => {
    let entry = depMap.get(name);
    if (!entry) {
      entry = {
        versions: new Set(),
        declaredIn: new Set(),
        usedSymbols: new Set(),
        consumerFiles: new Set(),
      };
      depMap.set(name, entry);
    }
    return entry;
  };

  for (const { pkgName, manifestPath } of listWorkspaceManifests(repoRoot)) {
    try {
      const pkgJson = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      for (const group of [pkgJson.dependencies, pkgJson.devDependencies]) {
        if (!group) continue;
        for (const [depName, ver] of Object.entries(group)) {
          const entry = ensure(depName);
          entry.versions.add(ver);
          entry.declaredIn.add(pkgName);
        }
      }
    } catch {
      // Ignore malformed manifest
    }
  }

  const files: string[] = [];
  for (const sub of scanSubdirs) {
    collectSourceFiles(path.join(repoRoot, sub), files);
  }

  for (const absFile of files) {
    const rel = path.relative(repoRoot, absFile).replace(/\\/g, '/');
    let content = '';
    try {
      content = fs.readFileSync(absFile, 'utf8');
    } catch {
      continue;
    }

    IMPORT_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = IMPORT_RE.exec(content)) !== null) {
      const clause = match[1] ?? '';
      const spec = match[2] ?? '';
      const pkgRoot = toPackageRoot(spec);
      if (!pkgRoot || pkgRoot.startsWith('@repo/')) continue;

      const entry = ensure(pkgRoot);
      entry.consumerFiles.add(rel);
      for (const sym of extractImportedSymbols(clause)) {
        entry.usedSymbols.add(sym);
      }
    }
  }

  const rnMap = loadRnTerrainMap();

  const items: DependencyCapabilityItem[] = Array.from(depMap.entries())
    .map(([name, data]) => ({
      name,
      versions: Array.from(data.versions).sort(),
      declaredIn: Array.from(data.declaredIn).sort(),
      usedSymbols: Array.from(data.usedSymbols).sort(),
      consumerFiles: Array.from(data.consumerFiles).sort(),
      rnTerrain: rnMap.get(name),
    }))
    .sort((a, b) => b.consumerFiles.length - a.consumerFiles.length || a.name.localeCompare(b.name));

  return {
    generatedAt: new Date().toISOString(),
    totalDeps: items.length,
    items,
  };
}
