import { useEffect, useMemo, useRef, useState } from 'react';
import type { GraphNode } from '@intuitui-labs/placid/browser';

interface TreeDir {
  name: string;
  fullPath: string;
  dirs: Map<string, TreeDir>;
  files: GraphNode[];
}

interface FolderTreeProps {
  nodes: GraphNode[];
  selectedNodeId: string | null;
  selectedFolderPath: string | null;
  onSelectNode: (nodeId: string) => void;
  onSelectFolder?: (folderPath: string) => void;
}

function buildTree(nodes: GraphNode[], filter: string): TreeDir {
  const root: TreeDir = { name: 'root', fullPath: '', dirs: new Map(), files: [] };
  const q = filter.trim().toLowerCase();

  for (const n of nodes) {
    if (n.kind !== 'file' && !n.path) continue;
    const p = (n.path ?? n.id).replace(/\\/g, '/');
    if (!p.startsWith('packages/') && !p.startsWith('apps/')) continue;
    if (q && !p.toLowerCase().includes(q) && !n.label.toLowerCase().includes(q)) continue;

    const parts = p.split('/').filter(Boolean);
    let curr = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i]!;
      let child = curr.dirs.get(seg);
      if (!child) {
        child = {
          name: seg,
          fullPath: curr.fullPath ? `${curr.fullPath}/${seg}` : seg,
          dirs: new Map(),
          files: [],
        };
        curr.dirs.set(seg, child);
      }
      curr = child;
    }
    if (n.kind === 'file') {
      curr.files.push(n);
    }
  }
  return root;
}

function isAncestorOf(dirPath: string, target: string | null): boolean {
  if (!dirPath || !target) return false;
  return target === dirPath || target.startsWith(`${dirPath}/`);
}

function TreeBranch({
  dir,
  depth,
  selectedNodeId,
  selectedFolderPath,
  onSelectNode,
  onSelectFolder,
  forceExpand,
}: {
  dir: TreeDir;
  depth: number;
  selectedNodeId: string | null;
  selectedFolderPath: string | null;
  onSelectNode: (nodeId: string) => void;
  onSelectFolder?: (folderPath: string) => void;
  forceExpand: boolean;
}) {
  const [open, setOpen] = useState(depth < 2);
  const activeRef = useRef<HTMLDivElement | null>(null);

  const activeTarget = selectedNodeId ?? selectedFolderPath;
  const shouldAutoExpand = isAncestorOf(dir.fullPath, activeTarget);

  useEffect(() => {
    if (shouldAutoExpand) setOpen(true);
  }, [shouldAutoExpand]);

  const isFolderActive = Boolean(dir.fullPath && selectedFolderPath === dir.fullPath && !selectedNodeId);

  useEffect(() => {
    if (isFolderActive) {
      activeRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isFolderActive]);

  const isOpen = forceExpand || open;

  const sortedDirs = useMemo(
    () => Array.from(dir.dirs.values()).sort((a, b) => a.name.localeCompare(b.name)),
    [dir.dirs]
  );
  const sortedFiles = useMemo(
    () => [...dir.files].sort((a, b) => a.label.localeCompare(b.label)),
    [dir.files]
  );

  return (
    <div>
      {dir.fullPath && (
        <div
          ref={isFolderActive ? activeRef : undefined}
          className={`tree-row ${isFolderActive ? 'active' : ''}`}
          style={{ paddingLeft: depth * 12 }}
          onClick={() => {
            setOpen((v) => !v);
            onSelectFolder?.(dir.fullPath);
          }}
        >
          <span>{isOpen ? '▾' : '▸'}</span>
          <span>📁 {dir.name}</span>
        </div>
      )}
      {isOpen && (
        <>
          {sortedDirs.map((sub) => (
            <TreeBranch
              key={sub.fullPath}
              dir={sub}
              depth={dir.fullPath ? depth + 1 : depth}
              selectedNodeId={selectedNodeId}
              selectedFolderPath={selectedFolderPath}
              onSelectNode={onSelectNode}
              onSelectFolder={onSelectFolder}
              forceExpand={forceExpand}
            />
          ))}
          {sortedFiles.map((file) => {
            const active = selectedNodeId === file.id;
            return (
              <FileRow
                key={file.id}
                file={file}
                active={active}
                paddingLeft={(dir.fullPath ? depth + 1 : depth) * 12 + 12}
                onSelectNode={onSelectNode}
              />
            );
          })}
        </>
      )}
    </div>
  );
}

function FileRow({
  file,
  active,
  paddingLeft,
  onSelectNode,
}: {
  file: GraphNode;
  active: boolean;
  paddingLeft: number;
  onSelectNode: (nodeId: string) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <div
      ref={ref}
      className={`tree-row ${active ? 'active' : ''}`}
      style={{ paddingLeft }}
      onClick={() => onSelectNode(file.id)}
      title={file.path ?? file.id}
    >
      <span>📄 {file.label}</span>
    </div>
  );
}

export function FolderTree({
  nodes,
  selectedNodeId,
  selectedFolderPath,
  onSelectNode,
  onSelectFolder,
}: FolderTreeProps) {
  const [filter, setFilter] = useState('');
  const tree = useMemo(() => buildTree(nodes, filter), [nodes, filter]);

  return (
    <aside className="sidebar-left" style={{ width: '100%', height: '100%' }}>
      <div className="sidebar-header">
        <strong style={{ fontSize: 12 }}>Codebase Folders</strong>
        <input
          type="text"
          placeholder="Filter files or folders..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div className="folder-tree">
        <TreeBranch
          dir={tree}
          depth={0}
          selectedNodeId={selectedNodeId}
          selectedFolderPath={selectedFolderPath}
          onSelectNode={onSelectNode}
          onSelectFolder={onSelectFolder}
          forceExpand={filter.trim().length > 0}
        />
      </div>
    </aside>
  );
}
