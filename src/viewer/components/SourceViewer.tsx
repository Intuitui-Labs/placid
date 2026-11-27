import { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';

interface SourceViewerProps {
  filePath: string;
  highlightLine?: number;
  targetSymbol?: string;
  theme?: 'light' | 'dark';
  isExpanded?: boolean;
  allNodeIds?: string[];
  onToggleExpand?: () => void;
  onNavigateFile?: (targetFileId: string, symbol?: string) => void;
  onInspectDependency?: (pkgName: string) => void;
  onSavedSync?: () => void;
}

const IMPORT_CLAUSE_RE = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
const REEXPORT_RE = /export\s+(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g;

function resolveWorkspaceImport(
  currentFile: string,
  specifier: string,
  allNodeIds: string[]
): string | null {
  const norm = currentFile.replace(/\\/g, '/');
  if (specifier.startsWith('.')) {
    const baseParts = norm.split('/').slice(0, -1);
    for (const seg of specifier.split('/')) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    const prefix = baseParts.join('/');
    const candidates = [
      prefix,
      `${prefix}.ts`,
      `${prefix}.tsx`,
      `${prefix}.js`,
      `${prefix}/index.ts`,
      `${prefix}/index.tsx`,
    ];
    for (const c of candidates) {
      if (allNodeIds.includes(c)) return c;
    }
    if (prefix.endsWith('.js')) {
      const tsCand = prefix.replace(/\.js$/, '.ts');
      if (allNodeIds.includes(tsCand)) return tsCand;
    }
  }
  if (specifier.startsWith('@repo/')) {
    const rest = specifier.replace(/^@repo\//, '');
    const pkg = rest.split('/')[0];
    const sub = rest.split('/').slice(1).join('/');
    const hit = allNodeIds.find((id) =>
      sub ? id.startsWith(`packages/${pkg}/`) && id.includes(sub) : id.startsWith(`packages/${pkg}/`)
    );
    if (hit) return hit;
  }
  return null;
}

function extractNpmRoot(specifier: string): string | null {
  if (
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.startsWith('@repo/') ||
    specifier.startsWith('@/') ||
    specifier.startsWith('node:')
  ) {
    return null;
  }
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split('/')[0] ?? specifier;
}

function extractSymbols(clause: string): string[] {
  const out: string[] = [];
  const braceMatch = clause.match(/\{([\s\S]*?)\}/);
  if (braceMatch?.[1]) {
    for (const part of braceMatch[1].split(',')) {
      const clean = part.replace(/^type\s+/, '').trim().split(/\s+as\s+/)[0]?.trim();
      if (clean && /^[A-Za-z_$][\w$]*$/.test(clean)) out.push(clean);
    }
  }
  const rest = clause.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
  if (rest && /^[A-Za-z_$][\w$]*$/.test(rest)) out.push(rest);
  return out;
}

function findSymbolLine(content: string, symbolName: string): number | undefined {
  const lines = content.split('\n');
  const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const defRe = new RegExp(
    `\\b(?:export\\s+(?:async\\s+)?(?:function|const|let|class|interface|type|enum)\\s+|function\\s+|class\\s+|const\\s+)${escaped}\\b`
  );
  for (let i = 0; i < lines.length; i++) {
    if (defRe.test(lines[i] ?? '')) return i + 1;
  }
  return undefined;
}

export function SourceViewer({
  filePath,
  highlightLine,
  targetSymbol,
  theme = 'light',
  isExpanded = false,
  allNodeIds = [],
  onToggleExpand,
  onNavigateFile,
  onInspectDependency,
  onSavedSync,
}: SourceViewerProps) {
  const [savedContent, setSavedContent] = useState<string>('');
  const [draft, setDraft] = useState<string>('');
  const [fontSize, setFontSize] = useState<number>(12);
  const [saveState, setSaveState] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      setSaveState('');
      const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
      if (!res.ok) {
        if (!cancelled) setError(`Cannot load source for ${filePath}`);
        return;
      }
      const data = (await res.json()) as { content: string };
      if (!cancelled) {
        setSavedContent(data.content);
        setDraft(data.content);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [filePath]);

  const resolvedLine = useMemo(() => {
    if (targetSymbol && draft) {
      return findSymbolLine(draft, targetSymbol) ?? highlightLine;
    }
    return highlightLine;
  }, [targetSymbol, draft, highlightLine]);

  useEffect(() => {
    const view = editorViewRef.current;
    if (!view || !resolvedLine) return;
    const total = view.state.doc.lines;
    const lineNum = Math.min(Math.max(1, resolvedLine), total);
    const lineInfo = view.state.doc.line(lineNum);
    view.dispatch({
      selection: { anchor: lineInfo.from, head: lineInfo.to },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    });
  }, [resolvedLine, savedContent]);

  const isDirty = draft !== savedContent;

  const parsedLinks = useMemo(() => {
    const localLinks: Array<{ spec: string; target: string; symbols: string[] }> = [];
    const npmLinks: Array<{ spec: string; pkg: string; symbols: string[] }> = [];
    const reexports: Array<{ spec: string; target: string }> = [];
    const seen = new Set<string>();

    IMPORT_CLAUSE_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = IMPORT_CLAUSE_RE.exec(draft)) !== null) {
      const clause = m[1] ?? '';
      const spec = m[2] ?? '';
      if (!spec || seen.has(spec)) continue;
      seen.add(spec);
      const symbols = extractSymbols(clause);
      const local = resolveWorkspaceImport(filePath, spec, allNodeIds);
      if (local) {
        localLinks.push({ spec, target: local, symbols });
      } else {
        const npmPkg = extractNpmRoot(spec);
        if (npmPkg) npmLinks.push({ spec, pkg: npmPkg, symbols });
      }
    }

    REEXPORT_RE.lastIndex = 0;
    while ((m = REEXPORT_RE.exec(draft)) !== null) {
      const spec = m[1] ?? '';
      const local = resolveWorkspaceImport(filePath, spec, allNodeIds);
      if (local) reexports.push({ spec, target: local });
    }

    return { localLinks, npmLinks, reexports };
  }, [draft, filePath, allNodeIds]);

  const handleSave = async (syncAfter: boolean) => {
    setSaveState('Saving...');
    const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: draft }),
    });
    if (!res.ok) {
      setSaveState('Save failed');
      return;
    }
    setSavedContent(draft);
    setSaveState(syncAfter ? 'Saved & syncing...' : 'Saved');
    if (syncAfter && onSavedSync) {
      onSavedSync();
    }
  };

  if (error) {
    return <div style={{ padding: 12, fontSize: 12, color: '#e11d48' }}>{error}</div>;
  }

  return (
    <div
      style={{
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        height: isExpanded ? '100%' : 'auto',
        border: '1px solid var(--border)',
        borderRadius: 6,
        overflow: 'hidden',
        background: 'var(--bg-item)',
      }}
    >
      <div
        style={{
          padding: '6px 10px',
          borderBottom: '1px solid var(--border)',
          fontSize: 11,
          fontWeight: 600,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <span>
          {filePath} {isDirty ? '• Unsaved' : ''}
        </span>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
          {targetSymbol && <span className="badge">Symbol: {targetSymbol}</span>}
          {resolvedLine ? <span className="badge">Line {resolvedLine}</span> : null}
          {saveState && <span className="badge">{saveState}</span>}
          <button
            type="button"
            className="badge"
            style={{ cursor: 'pointer' }}
            onClick={() => setFontSize((s) => Math.max(9, s - 1))}
            title="Zoom out code font"
          >
            A-
          </button>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fontSize}px</span>
          <button
            type="button"
            className="badge"
            style={{ cursor: 'pointer' }}
            onClick={() => setFontSize((s) => Math.min(20, s + 1))}
            title="Zoom in code font"
          >
            A+
          </button>
          {onToggleExpand && (
            <button
              type="button"
              className="badge"
              style={{ cursor: 'pointer' }}
              onClick={onToggleExpand}
            >
              {isExpanded ? '⤡ Collapse' : '⤢ Expand Page'}
            </button>
          )}
          <button
            type="button"
            className="badge"
            style={{ cursor: isDirty ? 'pointer' : 'default', opacity: isDirty ? 1 : 0.6 }}
            disabled={!isDirty}
            onClick={() => void handleSave(false)}
          >
            Save
          </button>
          <button
            type="button"
            className="badge"
            style={{ cursor: isDirty ? 'pointer' : 'default', opacity: isDirty ? 1 : 0.6 }}
            disabled={!isDirty}
            onClick={() => void handleSave(true)}
            title="Save file to disk and re-extract graph"
          >
            Save &amp; Sync
          </button>
        </div>
      </div>

      {(parsedLinks.localLinks.length > 0 || parsedLinks.npmLinks.length > 0 || parsedLinks.reexports.length > 0) && (
        <div
          style={{
            padding: '6px 8px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: 4,
            flexWrap: 'wrap',
            background: 'var(--bg-panel)',
            maxHeight: isExpanded ? 110 : 84,
            overflowY: 'auto',
          }}
        >
          {parsedLinks.reexports.map((r) => (
            <button
              key={`re:${r.spec}`}
              type="button"
              className="badge"
              style={{ cursor: 'pointer', color: '#059669' }}
              onClick={() => onNavigateFile?.(r.target, targetSymbol)}
              title={`Follow re-export to ${r.target}`}
            >
              ⇒ Follow Re-Export: {r.spec}
            </button>
          ))}
          {parsedLinks.localLinks.map((l) => (
            <span key={l.spec} style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
              <button
                type="button"
                className="badge"
                style={{ cursor: 'pointer' }}
                onClick={() => onNavigateFile?.(l.target, l.symbols[0])}
                title={`Open ${l.target}`}
              >
                ↗ {l.spec}
              </button>
              {l.symbols.slice(0, 3).map((sym) => (
                <button
                  key={`${l.spec}:${sym}`}
                  type="button"
                  className="badge"
                  style={{ cursor: 'pointer', opacity: 0.9 }}
                  onClick={() => onNavigateFile?.(l.target, sym)}
                  title={`Jump to definition of ${sym} in ${l.target}`}
                >
                  ƒ {sym}
                </button>
              ))}
            </span>
          ))}
          {parsedLinks.npmLinks.map((l) => (
            <button
              key={l.spec}
              type="button"
              className="badge"
              style={{ cursor: 'pointer', color: '#7c3aed' }}
              onClick={() => onInspectDependency?.(l.pkg)}
              title={`Inspect ${l.pkg} version & capabilities`}
            >
              📦 {l.pkg}
            </button>
          ))}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0 }}>
        <CodeMirror
          value={draft}
          height={isExpanded ? 'calc(100vh - 210px)' : '340px'}
          theme={theme === 'dark' ? oneDark : 'light'}
          extensions={[
            javascript({ typescript: true, jsx: true }),
            EditorView.theme({ '&': { fontSize: `${fontSize}px` } }),
          ]}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: true,
            bracketMatching: true,
            autocompletion: true,
          }}
          onCreateEditor={(view) => {
            editorViewRef.current = view;
          }}
          onChange={(value) => {
            setDraft(value);
            setSaveState('');
          }}
        />
      </div>
    </div>
  );
}
