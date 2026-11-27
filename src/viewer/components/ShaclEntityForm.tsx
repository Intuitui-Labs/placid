import { useEffect, useRef, useState } from 'react';
import { DataFactory, Parser, Writer, type Quad } from 'n3';

const SH_NS = 'http://www.w3.org/ns/shacl#';
const XSD_NS = 'http://www.w3.org/2001/XMLSchema#';
const RDF_FIRST = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first';
const RDF_REST = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest';
const RDF_NIL = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#nil';

interface ShaclFieldSpec {
  pathUri: string;
  label: string;
  datatypeUri?: string;
  minCount?: number;
  enumValues?: string[];
  value: string;
}

function parseRdfList(quads: Quad[], headValue: string): string[] {
  const out: string[] = [];
  let cursor = headValue;
  const seen = new Set<string>();
  while (cursor && cursor !== RDF_NIL && !seen.has(cursor)) {
    seen.add(cursor);
    const first = quads.find((q) => q.subject.value === cursor && q.predicate.value === RDF_FIRST);
    if (first) out.push(first.object.value);
    const rest = quads.find((q) => q.subject.value === cursor && q.predicate.value === RDF_REST);
    cursor = rest?.object.value ?? RDF_NIL;
  }
  return out;
}

function localName(uri: string): string {
  const idx = Math.max(uri.lastIndexOf('#'), uri.lastIndexOf('/'));
  return idx >= 0 ? uri.slice(idx + 1) : uri;
}

function parseShapeAndEntity(shapesTtl: string, entityTtl: string, shapeUri: string, subjectUri: string) {
  const shapeParser = new Parser();
  const shapeQuads = shapeParser.parse(shapesTtl);

  const entityParser = new Parser();
  const entityQuads = entityParser.parse(entityTtl);

  const literalValues = new Map<string, { value: string; datatype?: string }>();
  const nonLiteralQuads: Quad[] = [];
  for (const q of entityQuads) {
    if (q.subject.value === subjectUri && q.object.termType === 'Literal') {
      if (!literalValues.has(q.predicate.value)) {
        literalValues.set(q.predicate.value, {
          value: q.object.value,
          datatype: q.object.datatype?.value,
        });
      }
    } else {
      nonLiteralQuads.push(q);
    }
  }

  const propRefs = shapeQuads
    .filter((q) => q.subject.value === shapeUri && q.predicate.value === `${SH_NS}property`)
    .map((q) => q.object.value);

  const fields: ShaclFieldSpec[] = [];
  const coveredPaths = new Set<string>();

  for (const propNode of propRefs) {
    const pq = shapeQuads.filter((q) => q.subject.value === propNode);
    const pathUri = pq.find((q) => q.predicate.value === `${SH_NS}path`)?.object.value;
    if (!pathUri) continue;
    coveredPaths.add(pathUri);

    const name = pq.find((q) => q.predicate.value === `${SH_NS}name`)?.object.value ?? localName(pathUri);
    const datatypeUri =
      pq.find((q) => q.predicate.value === `${SH_NS}datatype`)?.object.value ?? literalValues.get(pathUri)?.datatype;
    const minCountRaw = pq.find((q) => q.predicate.value === `${SH_NS}minCount`)?.object.value;
    const inHead = pq.find((q) => q.predicate.value === `${SH_NS}in`)?.object.value;
    const enumValues = inHead ? parseRdfList(shapeQuads, inHead) : undefined;

    fields.push({
      pathUri,
      label: name,
      datatypeUri,
      minCount: minCountRaw ? Number(minCountRaw) : undefined,
      enumValues: enumValues && enumValues.length > 0 ? enumValues : undefined,
      value: literalValues.get(pathUri)?.value ?? '',
    });
  }

  // Include any entity literal properties not explicitly restricted in shape
  for (const [pathUri, info] of literalValues.entries()) {
    if (coveredPaths.has(pathUri)) continue;
    fields.push({
      pathUri,
      label: localName(pathUri),
      datatypeUri: info.datatype,
      value: info.value,
    });
  }

  return { fields, nonLiteralQuads };
}

export interface ShaclFormBridge {
  getShaclShapes: () => Promise<string>;
  getEntityTurtle: (packId: string, entityId: string) => Promise<{ turtle: string; subjectUri: string; shapeUri: string }>;
  applyRdfEdit: (packId: string, targetId: string, turtle: string) => Promise<{ ok?: boolean; staleness?: unknown[] }>;
}

interface ShaclEntityFormProps {
  packId: string;
  entityId: string;
  onApplied?: () => void;
  bridge?: ShaclFormBridge;
}

export function ShaclEntityForm({ packId, entityId, onApplied, bridge }: ShaclEntityFormProps) {
  const [shapesTtl, setShapesTtl] = useState<string>('');
  const [entityData, setEntityData] = useState<{ turtle: string; subjectUri: string; shapeUri: string } | null>(null);
  const [fields, setFields] = useState<ShaclFieldSpec[]>([]);
  const [preservedQuads, setPreservedQuads] = useState<Quad[]>([]);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [useRawLegacy, setUseRawLegacy] = useState<boolean>(false);
  const legacyHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setErrorMsg(null);
      setStatusMsg(null);
      try {
        let sText: string;
        let eJson: { turtle: string; subjectUri: string; shapeUri: string };
        if (bridge) {
          [sText, eJson] = await Promise.all([
            bridge.getShaclShapes(),
            bridge.getEntityTurtle(packId, entityId),
          ]);
        } else {
          const [shapesRes, entityRes] = await Promise.all([
            fetch('/api/ontology/shacl'),
            fetch(`/api/ontology/entity-ttl?pack=${encodeURIComponent(packId)}&id=${encodeURIComponent(entityId)}`),
          ]);
          if (!shapesRes.ok) throw new Error(`SHACL shapes HTTP ${shapesRes.status}`);
          if (!entityRes.ok) throw new Error(`Entity TTL HTTP ${entityRes.status}`);
          sText = await shapesRes.text();
          eJson = (await entityRes.json()) as { turtle: string; subjectUri: string; shapeUri: string };
        }
        if (cancelled) return;
        setShapesTtl(sText);
        setEntityData(eJson);

        const parsed = parseShapeAndEntity(sText, eJson.turtle, eJson.shapeUri, eJson.subjectUri);
        setFields(parsed.fields);
        setPreservedQuads(parsed.nonLiteralQuads);
      } catch (err) {
        if (!cancelled) setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [packId, entityId, bridge]);

  useEffect(() => {
    if (!useRawLegacy || !legacyHostRef.current || !shapesTtl || !entityData) return;
    let active = true;
    const mountLegacy = async () => {
      await import('@ulb-darmstadt/shacl-form');
      if (!active || !legacyHostRef.current) return;
      legacyHostRef.current.innerHTML = '';
      const el = document.createElement('shacl-form');
      el.setAttribute('data-shapes', shapesTtl);
      el.setAttribute('data-values', entityData.turtle);
      el.setAttribute('data-shape-subject', entityData.shapeUri);
      el.setAttribute('data-values-subject', entityData.subjectUri);
      el.setAttribute('data-mode', 'edit');
      legacyHostRef.current.appendChild(el);
    };
    void mountLegacy();
    return () => {
      active = false;
    };
  }, [useRawLegacy, shapesTtl, entityData]);

  const missingRequired = fields.some((f) => (f.minCount ?? 0) > 0 && f.value.trim().length === 0);

  const handleApply = async () => {
    if (!entityData) return;
    if (missingRequired) {
      setErrorMsg('Fill all required SHACL fields before saving.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { namedNode, literal, quad } = DataFactory;
      const writer = new Writer({
        prefixes: {
          pmk: 'https://w3id.org/polymath/meta-kernel#',
          rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
          rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
          xsd: XSD_NS,
        },
      });

      const subj = namedNode(entityData.subjectUri);
      for (const pq of preservedQuads) {
        writer.addQuad(pq);
      }
      for (const f of fields) {
        if (f.value.trim().length === 0) continue;
        const dt = f.datatypeUri ? namedNode(f.datatypeUri) : undefined;
        writer.addQuad(quad(subj, namedNode(f.pathUri), literal(f.value, dt)));
      }

      const turtle = await new Promise<string>((resolve, reject) => {
        writer.end((err, result) => {
          if (err) reject(err);
          else resolve(result ?? '');
        });
      });

      let data: { ok?: boolean; error?: string; staleness?: unknown[] };
      if (bridge) {
        data = await bridge.applyRdfEdit(packId, entityId, turtle);
      } else {
        const res = await fetch(`/api/engine/rdf/apply?pack=${encodeURIComponent(packId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetId: entityId, turtle }),
        });
        data = (await res.json()) as { ok?: boolean; error?: string; staleness?: unknown[] };
        if (!res.ok) {
          throw new Error(data.error ?? `HTTP ${res.status}`);
        }
      }
      setStatusMsg(`Saved & propagated (${data.staleness?.length ?? 0} stale targets updated)`);
      onApplied?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (errorMsg && !entityData) {
    return <div style={{ fontSize: 11, color: '#991b1b' }}>Inspector unavailable: {errorMsg}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <strong style={{ fontSize: 12 }}>SHACL Entity Inspector</strong>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className="placid-pill-btn"
            style={{ fontSize: 10, padding: '2px 7px' }}
            onClick={() => setUseRawLegacy((v) => !v)}
          >
            {useRawLegacy ? 'Token UI' : 'Raw SHACL'}
          </button>
          <span
            className="badge"
            style={{
              background: !missingRequired ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
              color: !missingRequired ? '#10b981' : '#ef4444',
              borderColor: 'transparent',
            }}
          >
            {!missingRequired ? 'Conforms' : 'Missing Req'}
          </span>
        </div>
      </div>

      {useRawLegacy ? (
        <div ref={legacyHostRef} style={{ maxHeight: 280, overflowY: 'auto' }} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {fields.map((field, idx) => {
            const isNum =
              field.datatypeUri?.endsWith('#integer') ||
              field.datatypeUri?.endsWith('#decimal') ||
              field.datatypeUri?.endsWith('#double');
            const required = (field.minCount ?? 0) > 0;

            return (
              <label key={field.pathUri} className="placid-form-field">
                <span className="placid-form-label">
                  <span>
                    {field.label}
                    {required ? ' *' : ''}
                  </span>
                  {field.datatypeUri && (
                    <span style={{ opacity: 0.7 }}>{localName(field.datatypeUri)}</span>
                  )}
                </span>

                {field.enumValues ? (
                  <select
                    className="placid-input"
                    value={field.value}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, value: v } : f)));
                    }}
                  >
                    {!field.enumValues.includes(field.value) && (
                      <option value={field.value}>{field.value || '— select —'}</option>
                    )}
                    {field.enumValues.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="placid-input"
                    type={isNum ? 'number' : 'text'}
                    value={field.value}
                    readOnly={field.pathUri.endsWith('#id')}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, value: v } : f)));
                    }}
                  />
                )}
              </label>
            );
          })}
        </div>
      )}

      {errorMsg && <div style={{ fontSize: 11, color: '#ef4444' }}>{errorMsg}</div>}
      {statusMsg && <div style={{ fontSize: 11, color: '#10b981' }}>{statusMsg}</div>}

      {!useRawLegacy && (
        <button
          type="button"
          className="placid-pill-btn placid-pill-btn--primary"
          style={{ width: 'fit-content', padding: '6px 12px' }}
          disabled={saving || missingRequired}
          onClick={() => void handleApply()}
        >
          {saving ? 'Applying & Validating...' : 'Apply & Propagate'}
        </button>
      )}
    </div>
  );
}
