import {
  AnalyzerSource,
  EdgeConfidence,
  GraphLayer,
  NodeKind,
  RelationKind,
  type CodeGraphDocument,
  type GraphEdge,
  type GraphNode,
} from '../generated/ontology.types.js';

export type DrillLevel = 'packages' | 'modules' | 'files' | 'symbols';

export interface DrillScope {
  level: DrillLevel;
  packageName?: string;
  modulePath?: string;
  fileId?: string;
}

export interface RollupProjection {
  nodes: GraphNode[];
  edges: GraphEdge[];
  edgeCounts: Record<string, number>;
}

const WORKSPACE_CONTAINERS = new Set(['packages', 'apps', 'services', 'crates', 'libs', 'modules']);

/**
 * Resolves a logical package/module group for any repository layout.
 * Honors explicit `node.package_name`, handles standard monorepo containers
 * (`apps/*`, `packages/*`, `services/*`, `crates/*`, `libs/*`, `modules/*`),
 * and falls back to `src/<dir>` or top-level directory names instead of
 * collapsing non-monorepo repos into `'root'`.
 */
export function resolvePackageName(node: GraphNode): string {
  if (node.package_name) return node.package_name;
  const p = (node.path ?? node.id).replace(/\\/g, '/').replace(/^\.\//, '');
  const parts = p.split('/').filter(Boolean);
  if (parts.length <= 1) return 'root';
  if (WORKSPACE_CONTAINERS.has(parts[0]!) && parts.length >= 3) {
    return `${parts[0]}/${parts[1]}`;
  }
  if (WORKSPACE_CONTAINERS.has(parts[0]!) && parts[1] && !parts[1].includes('.')) {
    return `${parts[0]}/${parts[1]}`;
  }
  if (parts[0] === 'src' && parts.length >= 3) {
    return `src/${parts[1]}`;
  }
  return parts[0]!;
}

function getPackageName(node: GraphNode): string {
  return resolvePackageName(node);
}

function getModulePath(node: GraphNode, pkgName: string): string {
  const p = (node.path ?? node.id).replace(/\\/g, '/');
  const rel = p.startsWith(`${pkgName}/`) ? p.slice(pkgName.length + 1) : p;
  const parts = rel.split('/').filter(Boolean);
  // Group one level below src/ if present (e.g. packages/core/src/adapters), else package root
  if (parts[0] === 'src' && parts.length >= 3) {
    return `${pkgName}/src/${parts[1]}`;
  }
  if (parts.length >= 2) {
    return `${pkgName}/${parts[0]}`;
  }
  return pkgName;
}

/**
 * Projects a raw CodeGraphDocument at a specific ontological abstraction level:
 *   packages -> modules -> files -> symbols
 */
export function projectGraphAtLevel(
  doc: CodeGraphDocument,
  scope: DrillScope,
  activeLayers?: Set<GraphLayer>
): RollupProjection {
  const allNodes = doc.nodes ?? [];
  const allEdges = (doc.edges ?? []).filter(
    (e) => !activeLayers || activeLayers.has(e.layer as GraphLayer)
  );
  const nodeById = new Map(allNodes.map((n) => [n.id, n]));
  const fileNodes = allNodes.filter((n) => n.kind === 'file');
  const edgeCounts: Record<string, number> = {};

  if (scope.level === 'packages') {
    const pkgNodes = new Map<string, GraphNode>();
    for (const f of fileNodes) {
      const pkg = getPackageName(f);
      const pkgId = `pkg:${pkg}`;
      if (!pkgNodes.has(pkgId)) {
        pkgNodes.set(pkgId, {
          id: pkgId,
          label: pkg,
          kind: NodeKind.package,
          package_name: pkg,
          source: AnalyzerSource.dependency_cruiser,
        });
      }
    }

    const pkgEdges = new Map<string, GraphEdge>();
    for (const e of allEdges) {
      if (e.layer !== 'import') continue;
      const fromNode = nodeById.get(e.from);
      const toNode = nodeById.get(e.to);
      if (!fromNode || !toNode) continue;
      const fromPkg = getPackageName(fromNode);
      const toPkg = getPackageName(toNode);
      if (fromPkg === toPkg) continue;

      const edgeId = `pkg-edge:${fromPkg}->${toPkg}`;
      edgeCounts[edgeId] = (edgeCounts[edgeId] ?? 0) + 1;
      const existing = pkgEdges.get(edgeId);
      pkgEdges.set(edgeId, {
        id: edgeId,
        from: `pkg:${fromPkg}`,
        to: `pkg:${toPkg}`,
        relation: RelationKind.IMPORTS,
        layer: GraphLayer.import,
        source: AnalyzerSource.dependency_cruiser,
        confidence: EdgeConfidence.exact,
        circular: existing?.circular || e.circular,
        rule_violation: existing?.rule_violation ?? e.rule_violation,
      });
    }

    return {
      nodes: Array.from(pkgNodes.values()),
      edges: Array.from(pkgEdges.values()),
      edgeCounts,
    };
  }

  if (scope.level === 'modules') {
    const modNodes = new Map<string, GraphNode>();
    const scopedFiles = scope.packageName
      ? fileNodes.filter((f) => getPackageName(f) === scope.packageName)
      : fileNodes;

    for (const f of scopedFiles) {
      const pkg = getPackageName(f);
      const mod = getModulePath(f, pkg);
      const modId = `mod:${mod}`;
      if (!modNodes.has(modId)) {
        modNodes.set(modId, {
          id: modId,
          label: mod.split('/').pop() ?? mod,
          kind: NodeKind.directory,
          path: mod,
          package_name: pkg,
          source: AnalyzerSource.dependency_cruiser,
        });
      }
    }

    const modEdges = new Map<string, GraphEdge>();
    for (const e of allEdges) {
      if (e.layer !== 'import') continue;
      const fromNode = nodeById.get(e.from);
      const toNode = nodeById.get(e.to);
      if (!fromNode || !toNode) continue;

      const fromPkg = getPackageName(fromNode);
      const toPkg = getPackageName(toNode);
      if (scope.packageName && fromPkg !== scope.packageName && toPkg !== scope.packageName) {
        continue;
      }

      const fromId =
        !scope.packageName || fromPkg === scope.packageName
          ? `mod:${getModulePath(fromNode, fromPkg)}`
          : `pkg:${fromPkg}`;
      const toId =
        !scope.packageName || toPkg === scope.packageName
          ? `mod:${getModulePath(toNode, toPkg)}`
          : `pkg:${toPkg}`;

      if (fromId === toId) continue;

      // Ensure external package boundary node exists
      if (fromId.startsWith('pkg:') && !modNodes.has(fromId)) {
        modNodes.set(fromId, {
          id: fromId,
          label: fromPkg,
          kind: NodeKind.package,
          package_name: fromPkg,
          source: AnalyzerSource.dependency_cruiser,
        });
      }
      if (toId.startsWith('pkg:') && !modNodes.has(toId)) {
        modNodes.set(toId, {
          id: toId,
          label: toPkg,
          kind: NodeKind.package,
          package_name: toPkg,
          source: AnalyzerSource.dependency_cruiser,
        });
      }

      const edgeId = `mod-edge:${fromId}->${toId}`;
      edgeCounts[edgeId] = (edgeCounts[edgeId] ?? 0) + 1;
      const existing = modEdges.get(edgeId);
      modEdges.set(edgeId, {
        id: edgeId,
        from: fromId,
        to: toId,
        relation: RelationKind.IMPORTS,
        layer: GraphLayer.import,
        source: AnalyzerSource.dependency_cruiser,
        confidence: EdgeConfidence.exact,
        circular: existing?.circular || e.circular,
        rule_violation: existing?.rule_violation ?? e.rule_violation,
      });
    }

    return {
      nodes: Array.from(modNodes.values()),
      edges: Array.from(modEdges.values()),
      edgeCounts,
    };
  }

  if (scope.level === 'files') {
    const modPrefix = scope.modulePath ?? '';
    const inMod = new Set(
      fileNodes
        .filter((f) => {
          const pkg = getPackageName(f);
          return !modPrefix || getModulePath(f, pkg) === modPrefix;
        })
        .map((f) => f.id)
    );

    const visibleFileIds = new Set<string>(inMod);
    const edges: GraphEdge[] = [];
    for (const e of allEdges) {
      if (e.layer !== 'import') continue;
      if (inMod.has(e.from) || inMod.has(e.to)) {
        edges.push(e);
        visibleFileIds.add(e.from);
        visibleFileIds.add(e.to);
      }
    }

    const nodes = Array.from(visibleFileIds)
      .map((id) => nodeById.get(id))
      .filter((n): n is GraphNode => Boolean(n))
      .slice(0, 200);

    return { nodes, edges, edgeCounts };
  }

  // scope.level === 'symbols'
  const fileId = scope.fileId;
  if (!fileId) return { nodes: [], edges: [], edgeCounts };

  const visibleIds = new Set<string>([fileId]);
  const edges: GraphEdge[] = [];
  for (const e of allEdges) {
    if (e.from === fileId || e.to === fileId) {
      edges.push(e);
      visibleIds.add(e.from);
      visibleIds.add(e.to);
    }
  }

  const nodes = Array.from(visibleIds)
    .map((id) => nodeById.get(id))
    .filter((n): n is GraphNode => Boolean(n))
    .slice(0, 200);

  return { nodes, edges, edgeCounts };
}

export interface GenericHolonInput {
  id: string;
  label: string;
  rung_id: string;
  parent_id?: string | null;
}

export interface GenericEdgeInput {
  id: string;
  from: string;
  to: string;
  relation: string;
  layer?: string;
}

export interface HolonRollupResult {
  rungId: string;
  nodes: GenericHolonInput[];
  edges: Array<GenericEdgeInput & { weight: number }>;
}

/**
 * Domain-agnostic holon rollup: aggregates edges between arbitrary holons up to a target `rungId`
 * defined by any Domain Pack's rung ladder (e.g. enterprise -> store_channel -> order_workflow).
 */
export function projectHolonsAtRung(
  holons: readonly GenericHolonInput[],
  edges: readonly GenericEdgeInput[],
  rungId: string,
  rungOrder: readonly string[]
): HolonRollupResult {
  const byId = new Map(holons.map((h) => [h.id, h]));
  const targetRank = rungOrder.indexOf(rungId);

  const resolveAncestorAtRung = (id: string): GenericHolonInput | null => {
    let curr = byId.get(id);
    const seen = new Set<string>();
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      if (curr.rung_id === rungId) return curr;
      const currRank = rungOrder.indexOf(curr.rung_id);
      if (targetRank >= 0 && currRank >= 0 && currRank < targetRank) {
        return curr;
      }
      curr = curr.parent_id ? byId.get(curr.parent_id) : undefined;
    }
    return null;
  };

  const rolledNodes = new Map<string, GenericHolonInput>();
  for (const h of holons) {
    if (h.rung_id === rungId) {
      rolledNodes.set(h.id, h);
    }
  }

  const rolledEdges = new Map<string, GenericEdgeInput & { weight: number }>();
  for (const e of edges) {
    const src = resolveAncestorAtRung(e.from);
    const dst = resolveAncestorAtRung(e.to);
    if (!src || !dst || src.id === dst.id) continue;
    rolledNodes.set(src.id, src);
    rolledNodes.set(dst.id, dst);
    const key = `${src.id}->${dst.id}:${e.relation}`;
    const existing = rolledEdges.get(key);
    if (existing) {
      existing.weight += 1;
    } else {
      rolledEdges.set(key, {
        id: `rollup:${key}`,
        from: src.id,
        to: dst.id,
        relation: e.relation,
        layer: e.layer,
        weight: 1,
      });
    }
  }

  return {
    rungId,
    nodes: Array.from(rolledNodes.values()),
    edges: Array.from(rolledEdges.values()),
  };
}
