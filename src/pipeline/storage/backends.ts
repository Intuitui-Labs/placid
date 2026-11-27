import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { CodeGraphDocument } from '../generated/ontology.types.js';

function escapeTurtle(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function safeUriLocal(id: string): string {
  return encodeURIComponent(id).replace(/%/g, '_');
}

/**
 * Serializes a CodeGraphDocument into RDF Turtle (.ttl) aligned with
 * the LinkML ontology (https://w3id.org/polymath/code-graph-ontology#).
 */
export function toRdfTurtle(doc: CodeGraphDocument): string {
  const lines: string[] = [
    '@prefix cgo: <https://w3id.org/polymath/code-graph-ontology#> .',
    '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
    '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
    '',
  ];

  for (const node of doc.nodes ?? []) {
    const uri = `cgo:node_${safeUriLocal(node.id)}`;
    lines.push(`${uri} a cgo:GraphNode ;`);
    lines.push(`  cgo:id "${escapeTurtle(node.id)}" ;`);
    lines.push(`  cgo:label "${escapeTurtle(node.label)}" ;`);
    lines.push(`  cgo:kind "${escapeTurtle(node.kind)}" ;`);
    if (node.path) lines.push(`  cgo:path "${escapeTurtle(node.path)}" ;`);
    lines.push(`  cgo:source "${escapeTurtle(node.source)}" .`);
    lines.push('');
  }

  for (const edge of doc.edges ?? []) {
    const uri = `cgo:edge_${safeUriLocal(edge.id)}`;
    lines.push(`${uri} a cgo:GraphEdge ;`);
    lines.push(`  cgo:id "${escapeTurtle(edge.id)}" ;`);
    lines.push(`  cgo:from cgo:node_${safeUriLocal(edge.from)} ;`);
    lines.push(`  cgo:to cgo:node_${safeUriLocal(edge.to)} ;`);
    lines.push(`  cgo:relation "${escapeTurtle(edge.relation)}" ;`);
    lines.push(`  cgo:layer "${escapeTurtle(edge.layer)}" ;`);
    lines.push(`  cgo:source "${escapeTurtle(edge.source)}" ;`);
    lines.push(`  cgo:confidence "${escapeTurtle(edge.confidence)}" .`);
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Persists the CodeGraphDocument according to the active storageBackend policy:
 * - json-postgres: writes ontology-validated JSON (+ SQL DDL reference)
 * - rdflib-sparql: writes RDF Turtle (.ttl) and optionally validates with pySHACL
 * - neo4j-n10s: writes RDF Turtle + Cypher neosemantics (n10s.rdf.import.fetch) script
 */
export function persistWithBackend(opts: {
  doc: CodeGraphDocument;
  outDir: string;
  backend: 'json-postgres' | 'rdflib-sparql' | 'neo4j-n10s';
  shaclPath?: string;
  runShacl?: boolean;
}): { primaryArtifact: string; shaclReport?: string } {
  fs.mkdirSync(opts.outDir, { recursive: true });
  const jsonPath = path.join(opts.outDir, `graph-${opts.doc.target_id}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(opts.doc, null, 2), 'utf8');

  if (opts.backend === 'json-postgres') {
    return { primaryArtifact: jsonPath };
  }

  const ttlPath = path.join(opts.outDir, `graph-${opts.doc.target_id}.ttl`);
  fs.writeFileSync(ttlPath, toRdfTurtle(opts.doc), 'utf8');

  let shaclReport: string | undefined;
  if (opts.runShacl && opts.shaclPath && fs.existsSync(opts.shaclPath)) {
    shaclReport = runShaclValidation({ shaclPath: opts.shaclPath, dataTurtlePath: ttlPath }).rawOutput;
  }

  if (opts.backend === 'neo4j-n10s') {
    const cypherPath = path.join(opts.outDir, `import-${opts.doc.target_id}.n10s.cypher`);
    const cypher = [
      '// Neo4j neosemantics (n10s) import for LinkML CodeGraphDocument',
      'CALL n10s.graphconfig.init({ handleVocabUris: "SHORTEN" });',
      `CALL n10s.rdf.import.fetch("file://${ttlPath.replace(/\\/g, '/')}", "Turtle");`,
      '',
    ].join('\n');
    fs.writeFileSync(cypherPath, cypher, 'utf8');
    return { primaryArtifact: cypherPath, shaclReport };
  }

  return { primaryArtifact: ttlPath, shaclReport };
}

export function runShaclValidation(opts: {
  shaclPath: string;
  dataTurtlePath: string;
}): { conforms: boolean; rawOutput: string } {
  try {
    const rawOutput = execFileSync(
      'uvx',
      ['--from', 'pyshacl', 'pyshacl', '-s', opts.shaclPath, opts.dataTurtlePath],
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
    );
    return { conforms: rawOutput.includes('Conforms: True'), rawOutput };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { conforms: false, rawOutput: msg };
  }
}
