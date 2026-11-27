<script lang="ts">
  import type { NodeProps } from '@xyflow/svelte';

  let { data }: NodeProps = $props();
  const payload = $derived(data as { label: string; count: number });
</script>

<div class="placid-lane-box">
  <div class="placid-lane-header">
    <span>{payload.label}</span>
    <span>{payload.count} items</span>
  </div>
</div>
