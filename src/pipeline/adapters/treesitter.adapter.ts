import fs from 'node:fs';
import path from 'node:path';
import { AnalyzerSource, NodeKind, RelationKind, EdgeConfidence, GraphLayer, type GraphEdge, type GraphNode } from '../generated/ontology.types.js';

/**
 * Structural AST adapter backed by web-tree-sitter (for multi-language / non-TS files
 * or structural file -> symbol containment). When tree-sitter WASM grammars are
 * configured, it parses AST declarations; otherwise returns empty without guessing.
 */
export async function runTreeSitterAdapter(opts: {
  repoRoot: string;
  targetPaths: string[];
  wasmGrammarPath?: string;
}): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  if (!opts.wasmGrammarPath || !fs.existsSync(opts.wasmGrammarPath)) {
    return { nodes: [], edges: [] };
  }

  const TreeSitter = await import('web-tree-sitter');
  await TreeSitter.Parser.init();
  const parser = new TreeSitter.Parser();
  const lang = await TreeSitter.Language.load(opts.wasmGrammarPath);
  parser.setLanguage(lang);

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  for (const relTarget of opts.targetPaths) {
    const absTarget = path.join(opts.repoRoot, relTarget);
    if (!fs.existsSync(absTarget)) continue;

    const walkFiles = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'dist') continue;
          out.push(...walkFiles(full));
        } else if (/\.(ts|tsx|js|jsx|py)$/.test(entry.name)) {
          out.push(full);
        }
      }
      return out;
    };

    const files = fs.statSync(absTarget).isDirectory() ? walkFiles(absTarget) : [absTarget];
    for (const file of files) {
      const rel = path.relative(opts.repoRoot, file).replace(/\\/g, '/');
      const code = fs.readFileSync(file, 'utf8');
      const tree = parser.parse(code);
      if (!tree) continue;

      for (const child of tree.rootNode.namedChildren) {
        if (
          child.type === 'function_declaration' ||
          child.type === 'class_declaration' ||
          child.type === 'export_statement'
        ) {
          const nameNode = child.childForFieldName('name') ?? child.namedChildren[0];
          const label = nameNode?.text?.slice(0, 64) ?? child.type;
          const symId = `ts:${rel}:${label}:${child.startPosition.row + 1}`;
          nodes.push({
            id: symId,
            label,
            kind: NodeKind.symbol,
            parent_id: rel,
            path: rel,
            line: child.startPosition.row + 1,
            source: AnalyzerSource.tree_sitter,
          });
          edges.push({
            id: `ts:CONTAINS:${rel}->${symId}`,
            from: rel,
            to: symId,
            relation: RelationKind.CONTAINS,
            layer: GraphLayer.symbol,
            source: AnalyzerSource.tree_sitter,
            confidence: EdgeConfidence.exact,
          });
        }
      }
    }
  }

  return { nodes, edges };
}
