import type { CanvasRippleRole, CanvasSkin } from './types';

export function resolveSkinNodeClass(
  skin: CanvasSkin,
  archetype: string | undefined,
  status: string | undefined,
  isSelected: boolean,
  rippleRole?: CanvasRippleRole
): string {
  const classes = ['placid-node'];

  if (skin === 'bpmn') {
    if (archetype === 'event' || archetype === 'start-event' || archetype === 'end-event') {
      classes.push('placid-node--bpmn-event');
    } else if (archetype === 'gateway') {
      classes.push('placid-node--bpmn-gateway');
    } else {
      classes.push('placid-node--bpmn-task');
    }
  } else {
    classes.push(`placid-node--${skin}`);
  }

  if (status === 'stale') classes.push('status-stale');
  if (status === 'critical') classes.push('status-critical');
  if (status === 'running') classes.push('status-running');
  if (isSelected) classes.push('is-selected');

  if (rippleRole === 'center') classes.push('placid-ripple--center');
  else if (rippleRole === 'upstream') classes.push('placid-ripple--upstream');
  else if (rippleRole === 'downstream-h1') classes.push('placid-ripple--down1');
  else if (rippleRole === 'downstream-h2') classes.push('placid-ripple--down2');
  else if (rippleRole === 'downstream-h3') classes.push('placid-ripple--down3');
  else if (rippleRole === 'dimmed') classes.push('placid-ripple--dimmed');

  return classes.join(' ');
}

export function resolveSkinGlyph(skin: CanvasSkin, archetype: string | undefined): string {
  if (skin === 'bpmn') {
    if (archetype === 'start-event' || archetype === 'event') return '◎';
    if (archetype === 'end-event') return '◉';
    if (archetype === 'gateway') return '◇';
    return '▭';
  }
  if (skin === 'workflow') {
    if (archetype === 'trigger') return '⚡';
    if (archetype === 'branch') return '⑂';
    return '⚙';
  }
  if (skin === 'architecture') {
    if (archetype === 'store') return '⛁';
    return '◫';
  }
  if (skin === 'mindmap') {
    return archetype === 'root' ? '✦' : '•';
  }
  return '◈';
}
