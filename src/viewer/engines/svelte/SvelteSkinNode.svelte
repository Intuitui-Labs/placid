<script lang="ts">
  import { Handle, Position, type NodeProps } from '@xyflow/svelte';
  import { resolveSkinGlyph, resolveSkinNodeClass, statusColor, type CanvasSkin, type PositionedNode } from '../../../canvas-core';

  type SkinNodeData = {
    node: PositionedNode;
    skin: CanvasSkin;
    isSelected: boolean;
  };

  let { data }: NodeProps = $props();
  const payload = $derived(data as unknown as SkinNodeData);
  const node = $derived(payload.node);
  const skin = $derived(payload.skin);
  const cls = $derived(resolveSkinNodeClass(skin, node.archetype, node.status, payload.isSelected, node.rippleRole));
  const glyph = $derived(resolveSkinGlyph(skin, node.archetype));
</script>

<div class={cls} style={`--node-accent: ${node.accent}`}>
  <Handle
    type="target"
    position={node.verticalHandles ? Position.Top : Position.Left}
    style={`background: ${node.accent}; border-color: var(--surface-elevated); width: 8px; height: 8px;`}
  />

  <div class="placid-node-header">
    <span class="placid-node-title" title={node.label}>
      <span style="opacity: 0.78; margin-right: 5px;">{glyph}</span>{node.label}
    </span>
    <span class="placid-status-dot" style={`background: ${statusColor(node.status)}`}></span>
  </div>

  {#if node.subtitle}
    <div class="placid-node-sub" title={node.subtitle}>{node.subtitle}</div>
  {/if}

  {#if node.badge || node.secondaryBadge || node.metrics?.durationLabel}
    <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 1px;">
      {#if node.badge}
        <span class="placid-node-chip">{node.badge}</span>
      {/if}
      {#if node.secondaryBadge}
        <span class="placid-node-chip">{node.secondaryBadge}</span>
      {:else if node.metrics?.durationLabel}
        <span class="placid-node-chip">{node.metrics.durationLabel}</span>
      {/if}
    </div>
  {/if}

  <Handle
    type="source"
    position={node.verticalHandles ? Position.Bottom : Position.Right}
    style={`background: ${node.accent}; border-color: var(--surface-elevated); width: 8px; height: 8px;`}
  />
</div>
