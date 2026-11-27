import { useMemo } from 'react';
import { getViolationsAndCycles, type CodeGraphDocument } from '@intuitui-labs/placid/browser';

interface ViolationsViewProps {
  doc: CodeGraphDocument;
  onSelectFile: (fileId: string) => void;
}

export function ViolationsView({ doc, onSelectFile }: ViolationsViewProps) {
  const { cycles, ruleViolations } = useMemo(() => getViolationsAndCycles(doc), [doc]);

  return (
    <div style={{ padding: 16, overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <h3>Architecture Health &amp; Violations</h3>
        <span className="badge">Circular Edges: {cycles.length}</span>
        <span className="badge">Rule Violations: {ruleViolations.length}</span>
      </div>

      <div>
        <h4 style={{ marginBottom: 8 }}>Rule Violations ({ruleViolations.length})</h4>
        {ruleViolations.length === 0 ? (
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>No rule violations reported in this target.</p>
        ) : (
          <ul className="list">
            {ruleViolations.slice(0, 150).map((e) => (
              <li key={e.id} className="clickable" onClick={() => onSelectFile(e.from)}>
                <div>
                  <strong>{e.rule_violation}</strong> · {e.from} → {e.to}
                </div>
                <span className="badge">{e.source}</span> <span className="badge">{e.confidence}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h4 style={{ marginBottom: 8 }}>Circular Dependencies ({cycles.length})</h4>
        {cycles.length === 0 ? (
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>No circular dependencies detected in this target.</p>
        ) : (
          <ul className="list">
            {cycles.slice(0, 150).map((e) => (
              <li key={e.id} className="clickable" onClick={() => onSelectFile(e.from)}>
                <div>
                  {e.from} ⇄ {e.to}
                </div>
                <span className="badge">circular</span> <span className="badge">{e.source}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
