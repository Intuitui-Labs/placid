import { useEffect, useMemo, useRef, useState } from 'react';
import type { GraphNode } from '@intuitui-labs/placid/browser';

interface SearchPaletteProps {
  nodes: GraphNode[];
  onSelect: (nodeId: string) => void;
}

export function SearchPalette({ nodes, onSelect }: SearchPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return nodes
      .filter((n) => n.id.toLowerCase().includes(q) || n.label.toLowerCase().includes(q))
      .slice(0, 12);
  }, [nodes, query]);

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        placeholder="Search files/symbols (Ctrl+K)..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: 210 }}
      />
      {matches.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            width: 360,
            maxHeight: 280,
            overflowY: 'auto',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            zIndex: 50,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          }}
        >
          {matches.map((m) => (
            <div
              key={m.id}
              className="tree-row"
              onClick={() => {
                onSelect(m.id);
                setQuery('');
              }}
            >
              <span className="badge">{m.kind}</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.id}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
