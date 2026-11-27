import type { VerificationReceipt } from './types';

interface VerifiersTabProps {
  packId: string;
  jdmEnabled?: boolean;
  jdmTablePath?: string;
  receipts: VerificationReceipt[];
  busy: boolean;
  jdmPayload: string;
  jdmResult: string | null;
  onChangeJdmPayload: (val: string) => void;
  onRunAllVerifiers: () => void;
  onEvaluateJdm: () => void;
}

export function VerifiersTab({
  packId,
  jdmEnabled = false,
  jdmTablePath,
  receipts,
  busy,
  jdmPayload,
  jdmResult,
  onChangeJdmPayload,
  onRunAllVerifiers,
  onEvaluateJdm,
}: VerifiersTabProps) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>Verification Receipts (pySHACL · CUE · Alloy · GoRules JDM · PySD)</h3>
        <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={onRunAllVerifiers} disabled={busy}>
          Run Full Verification Wave
        </button>
      </div>
      {receipts.map((r) => (
        <div key={r.receipt_id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>{r.verifier.toUpperCase()}</strong>
            <span className="badge" style={{ background: r.passed ? '#dcfce7' : '#fee2e2', color: r.passed ? '#166534' : '#991b1b' }}>
              {r.passed ? 'PASSED' : 'FAILED'}
            </span>
          </div>
          <div style={{ marginTop: 4 }}>{r.summary}</div>
        </div>
      ))}

      {jdmEnabled && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 13 }}>
            GoRules zen-engine Live JDM Evaluator{jdmTablePath ? ` (${jdmTablePath})` : ''}
          </h4>
          <textarea
            value={jdmPayload}
            onChange={(e) => onChangeJdmPayload(e.target.value)}
            rows={4}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: 12, padding: 8 }}
          />
          <button type="button" className="badge" style={{ marginTop: 8, cursor: 'pointer' }} onClick={onEvaluateJdm}>
            Evaluate {packId} JDM Table
          </button>
          {jdmResult && (
            <pre style={{ marginTop: 8, fontSize: 11, background: 'var(--bg-item)', padding: 8, borderRadius: 6 }}>{jdmResult}</pre>
          )}
        </div>
      )}
    </div>
  );
}
