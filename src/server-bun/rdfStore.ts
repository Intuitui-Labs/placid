import { Store } from 'oxigraph';
import type { MetaAtlasStore } from './db.js';

function esc(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export function localId(id: string): string {
  return encodeURIComponent(id).replace(/[^a-zA-Z0-9_]/g, '_');
}

const PMK_NS = 'https://w3id.org/polymath/meta-kernel#';

export function resolveEntityRef(store: MetaAtlasStore, packId: string, rawId: string): {
  kind: 'holon' | 'relator' | 'stock' | 'atom' | 'work_item';
  uri: string;
  shapeUri: string;
} | null {
  if (store.listHolons(packId).some((h) => h.id === rawId)) {
    return { kind: 'holon', uri: `${PMK_NS}holon_${localId(rawId)}`, shapeUri: `${PMK_NS}HolonShape` };
  }
  if (store.listRelators(packId).some((r) => r.id === rawId)) {
    return { kind: 'relator', uri: `${PMK_NS}relator_${localId(rawId)}`, shapeUri: `${PMK_NS}RelatorShape` };
  }
  if (store.listStocks(packId).some((s) => s.id === rawId)) {
    return { kind: 'stock', uri: `${PMK_NS}stock_${localId(rawId)}`, shapeUri: `${PMK_NS}StockShape` };
  }
  if (store.listAtoms(packId).some((a) => a.id === rawId)) {
    return { kind: 'atom', uri: `${PMK_NS}atom_${localId(rawId)}`, shapeUri: `${PMK_NS}KnowledgeAtomShape` };
  }
  if (store.listWorkNodes(packId).some((w) => w.node_id === rawId)) {
    return { kind: 'work_item', uri: `${PMK_NS}work_${localId(rawId)}`, shapeUri: `${PMK_NS}WorkItemShape` };
  }
  return null;
}

export function serializeEntityToTurtle(store: MetaAtlasStore, packId: string, rawId: string): {
  turtle: string;
  subjectUri: string;
  shapeUri: string;
  kind: 'holon' | 'relator' | 'stock' | 'atom' | 'work_item';
} | null {
  const ref = resolveEntityRef(store, packId, rawId);
  if (!ref) return null;

  const prefix = [
    '@prefix pmk: <https://w3id.org/polymath/meta-kernel#> .',
    '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
    '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
    '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
    '',
  ];

  if (ref.kind === 'holon') {
    const h = store.listHolons(packId).find((x) => x.id === rawId)!;
    prefix.push(`pmk:holon_${localId(h.id)} a pmk:Holon ;`);
    prefix.push(`  pmk:id "${esc(h.id)}" ;`);
    prefix.push(`  pmk:label "${esc(h.label)}" ;`);
    prefix.push(`  pmk:rung_id "${esc(h.rung_id)}"${h.description ? ' ;' : ' .'}`);
    if (h.description) prefix.push(`  pmk:description "${esc(h.description)}" .`);
  } else if (ref.kind === 'relator') {
    const r = store.listRelators(packId).find((x) => x.id === rawId)!;
    prefix.push(`pmk:relator_${localId(r.id)} a pmk:Relator ;`);
    prefix.push(`  pmk:label "${esc(r.label)}" ;`);
    prefix.push(`  pmk:relator_kind "${esc(r.relator_kind)}" ;`);
    if (r.state) prefix.push(`  pmk:state "${esc(r.state)}" ;`);
    if (r.polarity) prefix.push(`  pmk:polarity "${esc(r.polarity)}" ;`);
    const parts = r.participant_ids;
    parts.forEach((p, idx) => {
      prefix.push(`  pmk:participant_ids "${esc(p)}" ${idx === parts.length - 1 ? '.' : ';'}`);
    });
    if (parts.length === 0) prefix.push(`  pmk:id "${esc(r.id)}" .`);
  } else if (ref.kind === 'atom') {
    const a = store.listAtoms(packId).find((x) => x.id === rawId)!;
    prefix.push(`pmk:atom_${localId(a.id)} a pmk:KnowledgeAtom ;`);
    prefix.push(`  pmk:atom_kind "${esc(a.atom_kind)}" ;`);
    prefix.push(`  pmk:ruling_status "${esc(a.ruling_status)}" ;`);
    prefix.push(`  pmk:statement "${esc(a.statement)}"${a.formal_expr || (a.derived_from?.length ?? 0) > 0 ? ' ;' : ' .'}`);
    if (a.formal_expr) {
      prefix.push(`  pmk:formal_expr "${esc(a.formal_expr)}"${(a.derived_from?.length ?? 0) > 0 ? ' ;' : ' .'}`);
    }
    const deps = a.derived_from ?? [];
    deps.forEach((d, idx) => {
      prefix.push(`  pmk:derived_from "${esc(d)}" ${idx === deps.length - 1 ? '.' : ';'}`);
    });
  } else if (ref.kind === 'work_item') {
    const w = store.listWorkNodes(packId).find((x) => x.node_id === rawId)!;
    prefix.push(`pmk:work_${localId(w.node_id)} a pmk:WorkItem ;`);
    prefix.push(`  pmk:title "${esc(w.title)}" ;`);
    prefix.push(`  pmk:status "${esc(w.status)}" ;`);
    prefix.push(`  pmk:duration_ms ${Math.max(0, Math.round(w.duration_ms))} .`);
  } else {
    const s = store.listStocks(packId).find((x) => x.id === rawId)!;
    prefix.push(`pmk:stock_${localId(s.id)} a pmk:Stock ;`);
    prefix.push(`  pmk:label "${esc(s.label)}" ;`);
    prefix.push(`  pmk:unit "${esc(s.unit)}" ;`);
    prefix.push(`  pmk:initial_value ${Number(s.initial_value)} .`);
  }

  return {
    turtle: prefix.join('\n'),
    subjectUri: ref.uri,
    shapeUri: ref.shapeUri,
    kind: ref.kind,
  };
}

export function extractEntityFieldUpdatesFromTurtle(turtle: string, subjectUri: string): Record<string, string | number> {
  const ox = new Store();
  ox.load(turtle, { format: 'text/turtle' });
  const rows = ox.query(`SELECT ?p ?o WHERE { <${subjectUri}> ?p ?o . FILTER(isLiteral(?o)) }`);
  const out: Record<string, string | number> = {};
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!(row instanceof Map)) continue;
      const pTerm = row.get('p') as { value?: string } | undefined;
      const oTerm = row.get('o') as { value?: string; datatype?: { value?: string } } | undefined;
      if (!pTerm?.value || oTerm?.value === undefined) continue;
      const propName = pTerm.value.startsWith(PMK_NS) ? pTerm.value.slice(PMK_NS.length) : pTerm.value;
      const dt = oTerm.datatype?.value ?? '';
      if (dt.endsWith('#integer') || dt.endsWith('#decimal') || dt.endsWith('#double')) {
        const num = Number(oTerm.value);
        out[propName] = Number.isFinite(num) ? num : oTerm.value;
      } else {
        out[propName] = oTerm.value;
      }
    }
  }
  return out;
}

export function serializePackToTurtle(store: MetaAtlasStore, packId: string): string {
  const lines: string[] = [
    '@prefix pmk: <https://w3id.org/polymath/meta-kernel#> .',
    '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
    '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
    '@prefix owl: <http://www.w3.org/2002/07/owl#> .',
    '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
    '@prefix prov: <http://www.w3.org/ns/prov#> .',
    '',
    'pmk:Holon a owl:Class ; rdfs:label "Holon" .',
    'pmk:Relator a owl:Class ; rdfs:label "Relator" .',
    'pmk:Stock a owl:Class ; rdfs:label "Stock / Quality" .',
    'pmk:KnowledgeAtom a owl:Class ; rdfs:label "Knowledge Atom" .',
    'pmk:WorkItem a owl:Class ; rdfs:label "Work Item (WBS)" .',
    'pmk:PART_OF a owl:ObjectProperty ; rdfs:label "PART_OF" .',
    'pmk:MEDIATES a owl:ObjectProperty ; rdfs:label "MEDIATES" .',
    'pmk:BEARS a owl:ObjectProperty ; rdfs:label "BEARS" .',
    'pmk:DEFINES a owl:ObjectProperty ; rdfs:label "DEFINES" .',
    'pmk:DERIVES a owl:ObjectProperty ; rdfs:label "DERIVES" .',
    'pmk:CONSTRAINS a owl:ObjectProperty ; rdfs:label "CONSTRAINS" .',
    'pmk:GOVERNS a owl:ObjectProperty ; rdfs:label "GOVERNS" .',
    'pmk:SIMULATES a owl:ObjectProperty ; rdfs:label "SIMULATES" .',
    'pmk:DEPENDS_ON a owl:ObjectProperty ; rdfs:label "DEPENDS_ON" .',
    '',
  ];

  const uriByRawId = new Map<string, string>();
  for (const h of store.listHolons(packId)) uriByRawId.set(h.id, `pmk:holon_${localId(h.id)}`);
  for (const r of store.listRelators(packId)) uriByRawId.set(r.id, `pmk:relator_${localId(r.id)}`);
  for (const s of store.listStocks(packId)) uriByRawId.set(s.id, `pmk:stock_${localId(s.id)}`);
  for (const a of store.listAtoms(packId)) uriByRawId.set(a.id, `pmk:atom_${localId(a.id)}`);
  for (const w of store.listWorkNodes(packId)) uriByRawId.set(w.node_id, `pmk:work_${localId(w.node_id)}`);

  for (const h of store.listHolons(packId)) {
    const uri = `pmk:holon_${localId(h.id)}`;
    lines.push(`${uri} a pmk:Holon ;`);
    lines.push(`  pmk:id "${esc(h.id)}" ;`);
    lines.push(`  pmk:label "${esc(h.label)}" ;`);
    lines.push(`  rdfs:label "${esc(h.label)}" ;`);
    if (h.category) lines.push(`  pmk:category "${esc(h.category)}" ;`);
    if (h.description) lines.push(`  pmk:description "${esc(h.description)}" ;`);
    lines.push(`  pmk:rung_id "${esc(h.rung_id)}" .`);
    if (h.parent_id) {
      lines.push(`${uri} pmk:parent_id "${esc(h.parent_id)}" .`);
      const pUri = uriByRawId.get(h.parent_id);
      if (pUri) lines.push(`${uri} pmk:PART_OF ${pUri} .`);
    }
  }

  for (const r of store.listRelators(packId)) {
    const uri = `pmk:relator_${localId(r.id)}`;
    lines.push(`${uri} a pmk:Relator ;`);
    lines.push(`  pmk:id "${esc(r.id)}" ;`);
    lines.push(`  pmk:label "${esc(r.label)}" ;`);
    lines.push(`  pmk:relator_kind "${esc(r.relator_kind)}" ;`);
    if (r.state) lines.push(`  pmk:state "${esc(r.state)}" ;`);
    if (r.polarity) lines.push(`  pmk:polarity "${esc(r.polarity)}" ;`);
    for (const p of r.participant_ids) {
      lines.push(`  pmk:participant_ids "${esc(p)}" ;`);
      const pUri = uriByRawId.get(p);
      if (pUri) lines.push(`  pmk:MEDIATES ${pUri} ;`);
    }
    lines.push(`  rdfs:label "${esc(r.label)}" .`);
  }

  for (const s of store.listStocks(packId)) {
    const uri = `pmk:stock_${localId(s.id)}`;
    lines.push(`${uri} a pmk:Stock ;`);
    lines.push(`  pmk:id "${esc(s.id)}" ;`);
    lines.push(`  pmk:label "${esc(s.label)}" ;`);
    lines.push(`  rdfs:label "${esc(s.label)}" ;`);
    lines.push(`  pmk:bearer_id "${esc(s.bearer_id)}" ;`);
    lines.push(`  pmk:unit "${esc(s.unit)}" ;`);
    lines.push(`  pmk:initial_value ${Number(s.initial_value)} .`);
    const bUri = uriByRawId.get(s.bearer_id);
    if (bUri) lines.push(`${bUri} pmk:BEARS ${uri} .`);
  }

  for (const a of store.listAtoms(packId)) {
    const uri = `pmk:atom_${localId(a.id)}`;
    lines.push(`${uri} a pmk:KnowledgeAtom ;`);
    lines.push(`  pmk:id "${esc(a.id)}" ;`);
    lines.push(`  rdfs:label "${esc(`${a.atom_kind}: ${a.id}`)}" ;`);
    lines.push(`  pmk:atom_kind "${esc(a.atom_kind)}" ;`);
    lines.push(`  pmk:statement "${esc(a.statement)}" ;`);
    if (a.formal_expr) lines.push(`  pmk:formal_expr "${esc(a.formal_expr)}" ;`);
    lines.push(`  pmk:ruling_status "${esc(a.ruling_status)}" .`);
    for (const d of a.derived_from ?? []) {
      lines.push(`${uri} pmk:derived_from "${esc(d)}" .`);
    }
  }

  for (const w of store.listWorkNodes(packId)) {
    const uri = `pmk:work_${localId(w.node_id)}`;
    lines.push(`${uri} a pmk:WorkItem ;`);
    lines.push(`  pmk:id "${esc(w.node_id)}" ;`);
    lines.push(`  pmk:title "${esc(w.title)}" ;`);
    lines.push(`  rdfs:label "${esc(w.title)}" ;`);
    lines.push(`  pmk:status "${esc(w.status)}" ;`);
    lines.push(`  pmk:duration_ms ${Math.max(0, Math.round(w.duration_ms))} .`);
  }

  for (const e of store.listImpactEdges(packId)) {
    const uri = `pmk:edge_${localId(e.id)}`;
    lines.push(`${uri} a pmk:ImpactEdge ;`);
    lines.push(`  pmk:id "${esc(e.id)}" ;`);
    lines.push(`  pmk:source_id "${esc(e.source_id)}" ;`);
    lines.push(`  pmk:target_id "${esc(e.target_id)}" ;`);
    lines.push(`  pmk:edge_type "${esc(e.edge_type)}" ;`);
    lines.push(`  pmk:propagation_policy "${esc(e.propagation_policy)}" .`);
    const sUri = uriByRawId.get(e.source_id);
    const tUri = uriByRawId.get(e.target_id);
    if (sUri && tUri && /^[a-zA-Z0-9_]+$/.test(e.edge_type)) {
      lines.push(`${sUri} pmk:${e.edge_type} ${tUri} .`);
    }
  }

  return lines.join('\n');
}

export class OxigraphRdfService {
  private stores = new Map<string, Store>();
  private turtles = new Map<string, string>();

  syncPack(dbStore: MetaAtlasStore, packId: string): string {
    const ttl = serializePackToTurtle(dbStore, packId);
    const ox = new Store();
    ox.load(ttl, { format: 'text/turtle' });
    this.stores.set(packId, ox);
    this.turtles.set(packId, ttl);
    return ttl;
  }

  getTurtle(dbStore: MetaAtlasStore, packId: string): string {
    return this.turtles.get(packId) ?? this.syncPack(dbStore, packId);
  }

  querySparql(dbStore: MetaAtlasStore, packId: string, sparql: string): {
    head: { vars: string[] };
    results?: { bindings: Array<Record<string, { type: string; value: string; datatype?: string }>> };
    boolean?: boolean;
  } {
    let ox = this.stores.get(packId);
    if (!ox) {
      this.syncPack(dbStore, packId);
      ox = this.stores.get(packId)!;
    }

    const raw = ox.query(sparql);
    if (typeof raw === 'boolean') {
      return { head: { vars: [] }, boolean: raw };
    }

    const vars = new Set<string>();
    const bindings: Array<Record<string, { type: string; value: string; datatype?: string }>> = [];
    if (Array.isArray(raw)) {
      for (const row of raw) {
        if (row instanceof Map) {
          const obj: Record<string, { type: string; value: string; datatype?: string }> = {};
          for (const [k, term] of row.entries()) {
            vars.add(k);
            const t = term as { termType?: string; value?: string; datatype?: { value?: string } };
            const kind =
              t.termType === 'NamedNode' ? 'uri' : t.termType === 'BlankNode' ? 'bnode' : 'literal';
            obj[k] = {
              type: kind,
              value: t.value ?? String(term),
              ...(kind === 'literal' && t.datatype?.value ? { datatype: t.datatype.value } : {}),
            };
          }
          bindings.push(obj);
        }
      }
    }

    return { head: { vars: Array.from(vars) }, results: { bindings } };
  }
}
