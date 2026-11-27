import type { GraphNode } from '@intuitui-labs/placid/browser';
import { SearchPalette } from './SearchPalette';

interface ToolbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  showLegacy: boolean;
  onToggleLegacy: () => void;
  isCodePack: boolean;
  showCodeControls: boolean;
  showLeft: boolean;
  onToggleLeft: () => void;
  showRight: boolean;
  onToggleRight: () => void;
  nodes: GraphNode[];
  onSearchSelect: (nodeId: string) => void;
  appFilter: string;
  onChangeAppFilter: (app: string) => void;
  availableApps: string[];
  activePack?: string;
  availablePacks?: string[];
  onChangePack?: (packId: string) => void;
  staleCount?: number;
  onExtract: () => void;
  statusMsg: string;
}

export function Toolbar(props: ToolbarProps) {
  return (
    <header className="toolbar">
      <strong style={{ whiteSpace: 'nowrap' }}>Placid Meta-Atlas</strong>

      {props.availablePacks && props.availablePacks.length > 0 && props.onChangePack && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
          Pack
          <select value={props.activePack ?? 'business-erp'} onChange={(e) => props.onChangePack?.(e.target.value)}>
            {props.availablePacks.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      )}

      {typeof props.staleCount === 'number' && props.staleCount > 0 && (
        <span className="badge" style={{ background: '#fef3c7', color: '#92400e', fontWeight: 700, whiteSpace: 'nowrap' }}>
          ⚠ {props.staleCount} Stale
        </span>
      )}

      {props.isCodePack && props.showCodeControls && (
        <>
          <SearchPalette nodes={props.nodes} onSelect={props.onSearchSelect} />

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
            Scope
            <select value={props.appFilter} onChange={(e) => props.onChangeAppFilter(e.target.value)}>
              <option value="all">All Apps &amp; Packages</option>
              {props.availableApps.map((app) => (
                <option key={app} value={app}>
                  {app}
                </option>
              ))}
            </select>
          </label>

          <button type="button" onClick={props.onExtract} className="badge" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
            Re-Extract
          </button>

          <button type="button" className="badge" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={props.onToggleLeft}>
            {props.showLeft ? '◧ Hide Folders' : '◧ Folders'}
          </button>

          <button type="button" className="badge" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={props.onToggleRight}>
            {props.showRight ? '◨ Hide Inspector' : '◨ Inspector'}
          </button>
        </>
      )}

      <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {props.statusMsg}
      </span>

      <button
        type="button"
        className="badge"
        style={{
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          opacity: props.showLegacy ? 1 : 0.72,
          borderColor: props.showLegacy ? 'var(--accent)' : 'var(--border)',
        }}
        onClick={props.onToggleLegacy}
        title="Show or hide legacy diagram renderers (Reactodia, Cytoscape, AntV G6, 3D)"
      >
        {props.showLegacy ? 'Legacy: On' : 'Legacy: Off'}
      </button>

      <button type="button" className="badge" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={props.onToggleTheme}>
        {props.theme === 'light' ? 'Dark' : 'Light'}
      </button>
    </header>
  );
}
