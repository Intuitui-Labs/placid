import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';
import { OPERATION_CONTRACTS } from './operationContracts.js';

export interface DiscoveredBunRoute {
  routePath: string;
  sourceFile: string;
  line: number;
}

export interface ContractParityIssue {
  id: string;
  targetPath: string;
  plane: 'catalog' | 'transport' | 'mcp' | 'cli' | 'server_route';
  whatHappened: string;
  recommendedAction: string;
  triggeredBy: string[];
}

export interface ContractAuditResult {
  discoveredRoutes: DiscoveredBunRoute[];
  discoveredCliCommands: string[];
  issues: ContractParityIssue[];
}

interface AstNodeLike {
  type: string;
  loc?: { start?: { line?: number } } | null;
  [key: string]: unknown;
}

function normRel(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

function readSafe(absPath: string): string {
  return fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : '';
}

function parseTsAst(code: string, filename: string): AstNodeLike | null {
  try {
    const plugins: Array<'typescript' | 'jsx'> = ['typescript'];
    if (filename.endsWith('.tsx') || filename.endsWith('.jsx')) plugins.push('jsx');
    const ast = parse(code, {
      sourceType: 'unambiguous',
      plugins,
      errorRecovery: true,
    });
    return ast.program as unknown as AstNodeLike;
  } catch {
    return null;
  }
}

function walkAst(node: unknown, visit: (n: AstNodeLike) => void): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkAst(item, visit);
    return;
  }
  const rec = node as Record<string, unknown>;
  if (typeof rec.type === 'string') {
    visit(rec as unknown as AstNodeLike);
  }
  for (const [key, val] of Object.entries(rec)) {
    if (key === 'loc' || key === 'extra' || key === 'comments' || key === 'tokens') continue;
    if (val && typeof val === 'object') {
      walkAst(val, visit);
    }
  }
}

/**
 * Full TypeScript/TSX AST walker (powered by `@babel/parser`) collecting static `import`/`export ... from`
 * specifiers and dynamic `import('...')` calls cleanly without regex heuristics.
 */
export function buildTsAstImportGraph(
  repoRoot: string,
  tsFiles: readonly string[]
): {
  importsOf: Map<string, Set<string>>;
  importersOf: Map<string, Set<string>>;
} {
  const fileSet = new Set(tsFiles);
  const importsOf = new Map<string, Set<string>>();
  const importersOf = new Map<string, Set<string>>();

  for (const f of tsFiles) {
    importsOf.set(f, new Set());
    if (!importersOf.has(f)) importersOf.set(f, new Set());
  }

  const resolveSpecifier = (fromRel: string, spec: string): string | undefined => {
    if (spec === '@intuitui-labs/placid') return fileSet.has('src/pipeline/index.ts') ? 'src/pipeline/index.ts' : undefined;
    if (spec === '@intuitui-labs/placid/browser') return fileSet.has('src/pipeline/browser.ts') ? 'src/pipeline/browser.ts' : undefined;
    if (spec === '@intuitui-labs/placid/deps') return fileSet.has('src/pipeline/deps/index.ts') ? 'src/pipeline/deps/index.ts' : undefined;
    if (!spec.startsWith('.')) return undefined;

    const dir = path.posix.dirname(fromRel);
    const base = path.posix.normalize(path.posix.join(dir, spec));
    const noExt = base.replace(/\.(js|jsx|ts|tsx|mts|cts)$/, '');
    const candidates = [
      base,
      `${noExt}.ts`,
      `${noExt}.tsx`,
      `${noExt}.js`,
      `${noExt}/index.ts`,
      `${noExt}/index.tsx`,
    ];
    return candidates.find((c) => fileSet.has(c));
  };

  for (const rel of tsFiles) {
    const abs = path.join(repoRoot, rel);
    const ast = parseTsAst(readSafe(abs), rel);
    if (!ast) continue;

    const recordSpec = (spec: string) => {
      const resolved = resolveSpecifier(rel, spec);
      if (resolved && resolved !== rel) {
        importsOf.get(rel)!.add(resolved);
        if (!importersOf.has(resolved)) importersOf.set(resolved, new Set());
        importersOf.get(resolved)!.add(rel);
      }
    };

    walkAst(ast, (node) => {
      if (
        (node.type === 'ImportDeclaration' ||
          node.type === 'ExportNamedDeclaration' ||
          node.type === 'ExportAllDeclaration') &&
        node.source &&
        typeof (node.source as AstNodeLike).value === 'string'
      ) {
        recordSpec(String((node.source as AstNodeLike).value));
      } else if (
        node.type === 'CallExpression' &&
        (node.callee as AstNodeLike | undefined)?.type === 'Import' &&
        Array.isArray(node.arguments) &&
        node.arguments[0] &&
        (node.arguments[0] as AstNodeLike).type === 'StringLiteral'
      ) {
        recordSpec(String((node.arguments[0] as AstNodeLike).value));
      }
    });
  }

  return { importsOf, importersOf };
}

/**
 * Parses `src/server-bun/routes/*.ts` via `@babel/parser` AST to extract every equality-matched
 * `/api/engine/*` route string (ignoring prefix guards like `startsWith('/api/engine/project/')`).
 */
export function scanBunEngineRoutesAst(repoRoot: string): DiscoveredBunRoute[] {
  const routesDir = path.join(repoRoot, 'src', 'server-bun', 'routes');
  if (!fs.existsSync(routesDir)) return [];

  const results: DiscoveredBunRoute[] = [];
  const seen = new Set<string>();

  for (const file of fs.readdirSync(routesDir).sort()) {
    if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
    const abs = path.join(routesDir, file);
    const rel = normRel(path.join('src', 'server-bun', 'routes', file));
    const ast = parseTsAst(readSafe(abs), file);
    if (!ast) continue;

    walkAst(ast, (node) => {
      if (node.type === 'BinaryExpression' && (node.operator === '===' || node.operator === '==')) {
        const left = node.left as AstNodeLike | undefined;
        const right = node.right as AstNodeLike | undefined;
        if (
          left?.type === 'Identifier' &&
          left.name === 'pathname' &&
          right?.type === 'StringLiteral' &&
          typeof right.value === 'string' &&
          right.value.startsWith('/api/engine/')
        ) {
          if (!seen.has(right.value)) {
            seen.add(right.value);
            results.push({
              routePath: right.value,
              sourceFile: rel,
              line: right.loc?.start?.line ?? 1,
            });
          }
        }
      }
    });
  }

  return results;
}

/**
 * Parses `src/pipeline/cli.ts` via `@babel/parser` AST to collect all `subcmd === '...'` handlers.
 */
export function scanCliSubcommandsAst(repoRoot: string): string[] {
  const cliAbs = path.join(repoRoot, 'src', 'pipeline', 'cli.ts');
  if (!fs.existsSync(cliAbs)) return [];
  const ast = parseTsAst(readSafe(cliAbs), 'cli.ts');
  if (!ast) return [];
  const found = new Set<string>();

  walkAst(ast, (node) => {
    if (node.type === 'BinaryExpression' && (node.operator === '===' || node.operator === '==')) {
      const left = node.left as AstNodeLike | undefined;
      const right = node.right as AstNodeLike | undefined;
      if (
        left?.type === 'Identifier' &&
        left.name === 'subcmd' &&
        right?.type === 'StringLiteral' &&
        typeof right.value === 'string'
      ) {
        found.add(right.value);
      }
    }
  });

  return Array.from(found).sort();
}

/**
 * Structural cross-plane contract audit comparing live AST-extracted Bun routes and CLI dispatch
 * against the single typed `OPERATION_CONTRACTS` source of truth (zero substring heuristics).
 */
export function auditOperationContracts(repoRoot: string): ContractAuditResult {
  const discoveredRoutes = scanBunEngineRoutesAst(repoRoot);
  const discoveredCliCommands = scanCliSubcommandsAst(repoRoot);
  const issues: ContractParityIssue[] = [];

  const contractRoutes = new Set(
    OPERATION_CONTRACTS.map((c) => c.routePath).filter((r): r is string => Boolean(r))
  );

  // 1. Every live Bun `/api/engine/*` route must appear in `OPERATION_CONTRACTS`
  const missingRoutes = discoveredRoutes.filter((r) => !contractRoutes.has(r.routePath));
  if (missingRoutes.length > 0) {
    issues.push({
      id: 'contract:unregistered_bun_routes',
      targetPath: 'src/pipeline/operationContracts.ts',
      plane: 'catalog',
      whatHappened: `${missingRoutes.length} live Bun route(s) are absent from OPERATION_CONTRACTS: ${missingRoutes
        .map((r) => r.routePath)
        .join(', ')}.`,
      recommendedAction: 'Declare the route in `OPERATION_CONTRACTS` with explicit transport/MCP/CLI bindings or omitReason.',
      triggeredBy: missingRoutes.map((r) => `${r.sourceFile}:${r.line}`),
    });
  }

  // 2. Every contract declaring a CLI command must have an AST-verified `subcmd === '...'` handler in cli.ts
  const cliSet = new Set(discoveredCliCommands);
  const missingCli = OPERATION_CONTRACTS.filter((c) => c.cliCommand && !cliSet.has(c.cliCommand));
  if (missingCli.length > 0) {
    issues.push({
      id: 'contract:missing_cli_dispatch',
      targetPath: 'src/pipeline/cli.ts',
      plane: 'cli',
      whatHappened: `Contract CLI command(s) missing handler in cli.ts: ${missingCli
        .map((c) => `${c.id} (${c.cliCommand})`)
        .join(', ')}.`,
      recommendedAction: 'Implement the declared subcommand in `src/pipeline/cli.ts` or clear `cliCommand`.',
      triggeredBy: ['src/pipeline/operationContracts.ts'],
    });
  }

  // 3. Every contract route that exposes neither MCP, transportMethod, nor omitReason is incomplete
  const unexplainedOmissions = OPERATION_CONTRACTS.filter(
    (c) => (!c.mcp || !c.transportMethod) && !c.omitReason
  );
  if (unexplainedOmissions.length > 0) {
    issues.push({
      id: 'contract:unexplained_surface_gap',
      targetPath: 'src/pipeline/operationContracts.ts',
      plane: 'mcp',
      whatHappened: `Contract(s) missing MCP or transportMethod without omitReason: ${unexplainedOmissions
        .map((c) => c.id)
        .join(', ')}.`,
      recommendedAction: 'Either wire both MCP tool + PlacidTransport method or document an explicit `omitReason`.',
      triggeredBy: ['src/pipeline/operationContracts.ts'],
    });
  }

  return { discoveredRoutes, discoveredCliCommands, issues };
}
