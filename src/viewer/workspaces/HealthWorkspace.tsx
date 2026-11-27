import { lazy } from 'react';
import type { CodeGraphDocument } from '@intuitui-labs/placid/browser';

export type HealthSubTab = 'violations' | 'shacl' | 'docs' | 'sparnatural';

const ViolationsView = lazy(() =>
  import('../renderers/ViolationsView').then((m) => ({ default: m.ViolationsView }))
);
const SparnaturalPanel = lazy(() =>
  import('../renderers/SparnaturalPanel').then((m) => ({ default: m.SparnaturalPanel }))
);

interface HealthWorkspaceProps {
  doc: CodeGraphDocument;
  healthTab: HealthSubTab;
  shaclResult: { conforms: boolean; rawOutput: string } | null;
  onChangeHealthTab: (tab: HealthSubTab) => void;
  onRunShacl: () => void;
  onSelectFile: (id: string) => void;
}

export function HealthWorkspace({
  doc,
  healthTab,
  shaclResult,
  onChangeHealthTab,
  onRunShacl,
  onSelectFile,
}: HealthWorkspaceProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="subbar">
        {(
          [
            ['violations', 'Cycles & Violations'],
            ['shacl', 'pySHACL'],
            ['docs', 'Ontology Docs (pyLODE)'],
            ['sparnatural', 'Visual SPARQL'],
          ] as Array<[HealthSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`subtab-btn ${healthTab === id ? 'active' : ''}`}
            onClick={() => onChangeHealthTab(id)}
          >
            {label}
          </button>
        ))}
        {healthTab === 'shacl' && (
          <button type="button" className="badge" style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={onRunShacl}>
            Run pySHACL
          </button>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0 }}>
        {healthTab === 'violations' ? (
          <ViolationsView doc={doc} onSelectFile={onSelectFile} />
        ) : healthTab === 'shacl' ? (
          <div style={{ padding: 16, overflowY: 'auto', height: '100%' }}>
            <h3>pySHACL Constraint Validation</h3>
            <pre style={{ marginTop: 12, background: 'var(--bg-item)', padding: 12, borderRadius: 8, fontSize: 12 }}>
              {shaclResult ? shaclResult.rawOutput : 'Click "Run pySHACL" to validate the active monorepo graph.'}
            </pre>
          </div>
        ) : healthTab === 'docs' ? (
          <iframe title="pyLODE Ontology Docs" src="/api/ontology-docs" style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }} />
        ) : (
          <SparnaturalPanel />
        )}
      </div>
    </div>
  );
}
