import { useEffect, useState } from 'react';
import { parseMermaid, toMermaid, type CanvasGraphIR, type CanvasSkin } from '../../canvas-core';

interface MermaidSyncDrawerProps {
  ir: CanvasGraphIR;
  skin: CanvasSkin;
  onApplyMermaidIR: (nextIr: CanvasGraphIR) => void;
  onClose: () => void;
}

export function MermaidSyncDrawer({ ir, skin, onApplyMermaidIR, onClose }: MermaidSyncDrawerProps) {
  const [source, setSource] = useState<string>(() => toMermaid(ir, skin));
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setSource(toMermaid(ir, skin));
  }, [ir, skin]);

  const handleApply = () => {
    const parsed = parseMermaid(source, skin);
    if (parsed.nodes.length === 0) {
      setStatus('No nodes parsed from Mermaid text.');
      return;
    }
    onApplyMermaidIR(parsed);
    setStatus(`Synced ${parsed.nodes.length} nodes · ${parsed.edges.length} edges to active engine`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setStatus('Copied Mermaid DSL to clipboard');
    } catch {
      setStatus('Clipboard unavailable — select & copy text directly');
    }
  };

  return (
    <aside className="placid-drawer" aria-label="Mermaid Live Sync">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <strong style={{ fontSize: 13 }}>Mermaid ↔ Universal Canvas</strong>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Bidirectional DSL (`flowchart` / `mindmap`)</div>
        </div>
        <button type="button" className="placid-pill-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          className="placid-input"
          style={{
            flex: 1,
            minHeight: 220,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 11.5,
            lineHeight: 1.45,
            resize: 'none',
          }}
        />

        {status && (
          <div className="badge" style={{ width: 'fit-content' }}>
            {status}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="placid-pill-btn placid-pill-btn--primary" onClick={handleApply}>
            Apply to Active Engine
          </button>
          <button type="button" className="placid-pill-btn" onClick={() => setSource(toMermaid(ir, skin))}>
            Reset from Graph
          </button>
          <button type="button" className="placid-pill-btn" style={{ marginLeft: 'auto' }} onClick={() => void handleCopy()}>
            Copy DSL
          </button>
        </div>
      </div>
    </aside>
  );
}
