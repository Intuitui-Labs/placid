import fs from 'node:fs';
import path from 'node:path';

export interface TargetSlicePolicy {
  id: string;
  label: string;
  paths: string[];
  tsconfig: string;
  skipScip?: boolean;
}

export interface DomainRungDef {
  id: string;
  label: string;
  rank: number;
}

export interface DomainLaneRuleDef {
  id: string;
  label: string;
  rank: number;
  match_rungs?: string[];
  match_prefixes?: string[];
  match_kinds?: string[];
}

export interface DomainLaneLensDef {
  id: string;
  label: string;
  lanes: DomainLaneRuleDef[];
}

export interface DomainPackPolicy {
  active: string;
  packsDir: string;
  available: string[];
}

export interface GraphPolicyConfig {
  activeTarget: string;
  targets: TargetSlicePolicy[];
  domainPack?: DomainPackPolicy;
  engineBun?: { baseUrl: string };
  analyzers: {
    dependencyCruiser: { enabled: boolean; config: string };
    scip: { enabled: boolean; tool: string };
    treeSitter: { enabled: boolean; reason?: string };
    joern: { enabled: boolean; cpgPath: string };
    codeql: { enabled: boolean; dbPath: string };
  };
  ontology: {
    canonical: 'linkml';
    metaKernel?: string;
    codeSchema: string;
    shaclConstraints: string;
    nvidiaAutoOntology: {
      enabled: boolean;
      endpoint: string;
      mcpServer: string;
    };
  };
  storageBackend: {
    active: 'json-postgres' | 'rdflib-sparql' | 'neo4j-n10s';
    available: Array<'json-postgres' | 'rdflib-sparql' | 'neo4j-n10s'>;
  };
  renderer: {
    active: 'cytoscape' | 'g6' | 'sparnatural';
    available: Array<'cytoscape' | 'g6' | 'sparnatural'>;
    layout: 'elk';
  };
}

export const DEFAULT_GRAPH_POLICY: GraphPolicyConfig = {
  activeTarget: 'full',
  targets: [
    {
      id: 'full',
      label: 'Full Monorepo (Packages & Apps)',
      paths: ['packages', 'apps'],
      tsconfig: 'tsconfig.json',
      skipScip: true,
    },
  ],
  domainPack: {
    active: 'business-erp',
    packsDir: 'ontology/packs',
    available: ['business-erp', 'placid'],
  },
  engineBun: {
    baseUrl: 'http://127.0.0.1:4312',
  },
  analyzers: {
    dependencyCruiser: { enabled: true, config: '.dependency-cruiser.cjs' },
    scip: { enabled: true, tool: '@sourcegraph/scip-typescript' },
    treeSitter: { enabled: false },
    joern: { enabled: false, cpgPath: '.tmp/joern-cpg.bin' },
    codeql: { enabled: false, dbPath: '.tmp/codeql-db' },
  },
  ontology: {
    canonical: 'linkml',
    metaKernel: 'ontology/meta-kernel.linkml.yaml',
    codeSchema: 'ontology/code-graph.linkml.yaml',
    shaclConstraints: 'ontology/constraints.shacl.ttl',
    nvidiaAutoOntology: { enabled: false, endpoint: 'http://localhost:8000', mcpServer: 'nvidia-auto-ontology' },
  },
  storageBackend: { active: 'json-postgres', available: ['json-postgres', 'rdflib-sparql', 'neo4j-n10s'] },
  renderer: { active: 'cytoscape', available: ['cytoscape', 'g6', 'sparnatural'], layout: 'elk' },
};

export function loadGraphPolicy(repoRoot: string): GraphPolicyConfig {
  const policyPath = path.join(repoRoot, 'graph-policy.config.json');
  if (!fs.existsSync(policyPath)) {
    return DEFAULT_GRAPH_POLICY;
  }
  const raw = fs.readFileSync(policyPath, 'utf8');
  return JSON.parse(raw) as GraphPolicyConfig;
}

export function resolveTargetSlice(
  policy: GraphPolicyConfig,
  targetId?: string
): TargetSlicePolicy {
  const id = targetId ?? policy.activeTarget;
  const found = policy.targets.find((t) => t.id === id);
  if (!found) {
    throw new Error(`Unknown target slice "${id}". Available: ${policy.targets.map((t) => t.id).join(', ')}`);
  }
  return found;
}
