export type WorkspaceId = 'atlas' | 'catalog' | 'sparql' | 'perspectives' | 'architecture' | 'code' | 'deps' | 'health';

interface WorkspaceRailProps {
  active: WorkspaceId;
  onChange: (id: WorkspaceId) => void;
  isCodePack: boolean;
  healthAlertCount: number;
  staleCount?: number;
}

const DOMAIN_ITEMS: Array<{ id: WorkspaceId; icon: string; label: string }> = [
  { id: 'atlas', icon: '◈', label: 'Meta-Atlas' },
  { id: 'catalog', icon: '⊞', label: 'Catalog' },
  { id: 'sparql', icon: '⌕', label: 'SPARQL' },
  { id: 'perspectives', icon: '🎭', label: 'Perspectives' },
];

const CODE_ITEMS: Array<{ id: WorkspaceId; icon: string; label: string }> = [
  { id: 'atlas', icon: '◈', label: 'Meta-Atlas' },
  { id: 'catalog', icon: '⊞', label: 'Catalog' },
  { id: 'architecture', icon: '◫', label: 'Arch Graph' },
  { id: 'code', icon: '⟨/⟩', label: 'Code' },
  { id: 'deps', icon: '📦', label: 'Deps' },
  { id: 'health', icon: '🛡', label: 'Health' },
  { id: 'sparql', icon: '⌕', label: 'SPARQL' },
  { id: 'perspectives', icon: '🎭', label: 'Perspectives' },
];

export function WorkspaceRail({ active, onChange, isCodePack, healthAlertCount, staleCount = 0 }: WorkspaceRailProps) {
  const items = isCodePack ? CODE_ITEMS : DOMAIN_ITEMS;

  return (
    <nav className="workspace-rail" aria-label="Workspaces">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`rail-btn ${active === item.id ? 'active' : ''}`}
          onClick={() => onChange(item.id)}
          title={item.label}
        >
          <span className="rail-icon">{item.icon}</span>
          <span className="rail-label">{item.label}</span>
          {item.id === 'health' && healthAlertCount > 0 && (
            <span className="rail-badge">{healthAlertCount}</span>
          )}
          {item.id === 'atlas' && staleCount > 0 && (
            <span className="rail-badge" style={{ background: '#d97706' }}>{staleCount}</span>
          )}
        </button>
      ))}
    </nav>
  );
}
