import type { CanvasGraphIR, CanvasIREdge, CanvasIRNode, CanvasSkin } from './types';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_]/g, '_');
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `n_${cleaned}`;
}

function escapeLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim();
}

function wrapMermaidNode(safeId: string, node: CanvasIRNode, skin: CanvasSkin): string {
  const lbl = escapeLabel(node.label);
  if (skin === 'bpmn') {
    if (node.archetype === 'event' || node.archetype === 'start-event' || node.archetype === 'end-event') {
      return `${safeId}(("${lbl}"))`;
    }
    if (node.archetype === 'gateway') {
      return `${safeId}{"${lbl}"}`;
    }
  }
  if (skin === 'workflow' && node.archetype === 'trigger') {
    return `${safeId}(["${lbl}"])`;
  }
  if (skin === 'architecture' && node.archetype === 'store') {
    return `${safeId}[("${lbl}")]`;
  }
  return `${safeId}["${lbl}"]`;
}

/**
 * Serializes a CanvasGraphIR cleanly to Mermaid flowchart or mindmap syntax.
 */
export function toMermaid(ir: CanvasGraphIR, skinOverride?: CanvasSkin): string {
  const skin = skinOverride ?? ir.defaultSkin;
  const idMap = new Map<string, string>();
  const used = new Set<string>();

  for (const n of ir.nodes) {
    let base = sanitizeId(n.id);
    let candidate = base;
    let suffix = 1;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix++}`;
    }
    used.add(candidate);
    idMap.set(n.id, candidate);
  }

  if (skin === 'mindmap') {
    const byId = new Map(ir.nodes.map((n) => [n.id, n]));
    const children = new Map<string, CanvasIRNode[]>();
    const hasParent = new Set<string>();

    for (const n of ir.nodes) {
      if (n.parentId && byId.has(n.parentId) && n.parentId !== n.id) {
        hasParent.add(n.id);
        const list = children.get(n.parentId) ?? [];
        list.push(n);
        children.set(n.parentId, list);
      }
    }
    for (const e of ir.edges) {
      if (!hasParent.has(e.to) && byId.has(e.from) && byId.has(e.to) && e.from !== e.to) {
        hasParent.add(e.to);
        const list = children.get(e.from) ?? [];
        list.push(byId.get(e.to)!);
        children.set(e.from, list);
      }
    }

    const roots = ir.nodes.filter((n) => !hasParent.has(n.id));
    const lines = ['mindmap'];
    const visited = new Set<string>();
    const emit = (node: CanvasIRNode, depth: number) => {
      if (visited.has(node.id) || depth > 8) return;
      visited.add(node.id);
      const indent = '  '.repeat(depth + 1);
      lines.push(`${indent}${idMap.get(node.id)}(${escapeLabel(node.label)})`);
      for (const kid of children.get(node.id) ?? []) {
        emit(kid, depth + 1);
      }
    };

    if (roots.length === 1) {
      emit(roots[0]!, 0);
    } else {
      lines.push('  root((Meta-Atlas))');
      for (const r of roots) emit(r, 1);
    }
    return lines.join('\n');
  }

  const dir = ir.defaultArrangement === 'dag-tb' ? 'TB' : 'LR';
  const lines: string[] = [`flowchart ${dir}`];
  const nodeById = new Map(ir.nodes.map((n) => [n.id, n]));

  for (const n of ir.nodes) {
    lines.push(`  ${wrapMermaidNode(idMap.get(n.id)!, n, skin)}`);
  }

  for (const e of ir.edges) {
    const src = idMap.get(e.from);
    const dst = idMap.get(e.to);
    if (!src || !dst || !nodeById.has(e.from) || !nodeById.has(e.to)) continue;
    const arrow = e.critical ? '==>' : e.animated ? '-.->' : '-->';
    const lbl = e.label ? `|"${escapeLabel(e.label)}"|` : '';
    lines.push(`  ${src} ${arrow}${lbl} ${dst}`);
  }

  return lines.join('\n');
}

function parseNodeToken(token: string): { id: string; label: string; archetype?: string } {
  const trimmed = token.trim();
  const patterns: Array<{ re: RegExp; archetype?: string }> = [
    { re: /^([A-Za-z0-9_:-]+)\(\(\s*"?([^"]*)"?\s*\)\)$/, archetype: 'event' },
    { re: /^([A-Za-z0-9_:-]+)\(\[\s*"?([^"\]]*)"?\s*\]\)$/, archetype: 'trigger' },
    { re: /^([A-Za-z0-9_:-]+)\[\(\s*"?([^"]*)"?\s*\)\]$/, archetype: 'store' },
    { re: /^([A-Za-z0-9_:-]+)\{\s*"?([^}"]*)"?\s*\}$/, archetype: 'gateway' },
    { re: /^([A-Za-z0-9_:-]+)\[\s*"?([^"\]]*)"?\s*\]$/, archetype: 'task' },
    { re: /^([A-Za-z0-9_:-]+)\(\s*"?([^")]*)"?\s*\)$/, archetype: 'task' },
  ];
  for (const p of patterns) {
    const m = trimmed.match(p.re);
    if (m) {
      return { id: m[1]!, label: (m[2] ?? m[1]!).trim(), archetype: p.archetype };
    }
  }
  const bare = trimmed.replace(/[^A-Za-z0-9_:-]/g, '');
  return { id: bare || trimmed, label: bare || trimmed };
}

/**
 * Parses Mermaid flowchart or indented mindmap syntax back into a CanvasGraphIR.
 */
export function parseMermaid(source: string, fallbackSkin: CanvasSkin = 'workflow'): CanvasGraphIR {
  const rawLines = source
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0 && !l.trim().startsWith('%%'));

  if (rawLines.length === 0) {
    return { nodes: [], edges: [], defaultSkin: fallbackSkin, defaultArrangement: 'dag-lr' };
  }

  const header = rawLines[0]!.trim();
  const nodeMap = new Map<string, CanvasIRNode>();
  const edges: CanvasIREdge[] = [];

  if (header.toLowerCase().startsWith('mindmap')) {
    const stack: Array<{ indent: number; id: string }> = [];
    rawLines.slice(1).forEach((line, idx) => {
      const indent = line.search(/\S/);
      const parsed = parseNodeToken(line.trim());
      const id = parsed.id || `mm_${idx}`;
      while (stack.length > 0 && stack[stack.length - 1]!.indent >= indent) {
        stack.pop();
      }
      const parent = stack[stack.length - 1]?.id ?? null;
      nodeMap.set(id, {
        id,
        label: parsed.label || id,
        skin: 'mindmap',
        archetype: parent ? 'branch' : 'root',
        accent: parent ? '#0284c7' : '#7c3aed',
        status: 'idle',
        parentId: parent,
      });
      if (parent) {
        edges.push({
          id: `e_${parent}_${id}_${idx}`,
          from: parent,
          to: id,
          kind: 'mindmap',
          color: '#0284c7',
          strokeWidth: 1.8,
        });
      }
      stack.push({ indent, id });
    });

    return {
      nodes: Array.from(nodeMap.values()),
      edges,
      defaultSkin: 'mindmap',
      defaultArrangement: 'radial-tree',
    };
  }

  const isTB = /\b(TB|TD)\b/i.test(header);
  const edgeRe = /^(.*?)\s*(-->|-\.->|==>|<-->)\s*(?:\|"?([^"|]+)"?\|\s*)?(.*)$/;
  const groupStack: string[] = [];

  const ensureNode = (rawToken: string) => {
    const parsed = parseNodeToken(rawToken);
    if (!parsed.id) return null;
    const existing = nodeMap.get(parsed.id);
    if (!existing) {
      nodeMap.set(parsed.id, {
        id: parsed.id,
        label: parsed.label,
        skin: fallbackSkin,
        archetype: parsed.archetype ?? 'task',
        badge: parsed.archetype ? parsed.archetype.toUpperCase() : undefined,
        accent: parsed.archetype === 'gateway' ? '#d97706' : parsed.archetype === 'event' ? '#10b981' : '#0284c7',
        status: 'idle',
        parentId: groupStack[groupStack.length - 1] ?? null,
      });
    } else if (parsed.label && existing.label === existing.id && parsed.label !== parsed.id) {
      existing.label = parsed.label;
      if (parsed.archetype) existing.archetype = parsed.archetype;
    }
    return nodeMap.get(parsed.id)!;
  };

  rawLines.slice(1).forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (/^(flowchart|graph|classDef|class |style |linkStyle )/i.test(line)) return;
    if (line.toLowerCase().startsWith('subgraph ')) {
      const gid = sanitizeId(line.slice(9).trim());
      nodeMap.set(gid, {
        id: gid,
        label: line.slice(9).trim(),
        skin: fallbackSkin,
        archetype: 'container',
        isGroup: true,
        accent: '#64748b',
        parentId: groupStack[groupStack.length - 1] ?? null,
      });
      groupStack.push(gid);
      return;
    }
    if (line === 'end') {
      groupStack.pop();
      return;
    }

    const edgeMatch = line.match(edgeRe);
    if (edgeMatch) {
      const fromNode = ensureNode(edgeMatch[1]!);
      const arrow = edgeMatch[2]!;
      const label = edgeMatch[3]?.trim();
      const toNode = ensureNode(edgeMatch[4]!);
      if (fromNode && toNode) {
        const critical = arrow === '==>';
        const animated = arrow === '-.->';
        edges.push({
          id: `m_${fromNode.id}_${toNode.id}_${idx}`,
          from: fromNode.id,
          to: toNode.id,
          label,
          kind: critical ? 'critical' : 'flow',
          critical,
          animated,
          color: critical ? '#dc2626' : '#64748b',
          strokeWidth: critical ? 2.5 : 1.6,
        });
      }
      return;
    }

    ensureNode(line);
  });

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
    defaultSkin: fallbackSkin,
    defaultArrangement: isTB ? 'dag-tb' : 'dag-lr',
  };
}
