import { mount, unmount } from 'svelte';
import type { MountedEngineHandle, MountedEngineProps } from '../../../canvas-core';
import SvelteFlowEngine from './SvelteFlowEngine.svelte';

export function mountSvelteEngine(container: HTMLElement, initialProps: MountedEngineProps): MountedEngineHandle {
  const instance = mount(SvelteFlowEngine, {
    target: container,
    props: { initialProps },
  }) as unknown as {
    applyProps: (next: MountedEngineProps) => void;
    getDomCount: () => number;
  };

  return {
    update(nextProps) {
      instance.applyProps(nextProps);
    },
    destroy() {
      void unmount(instance);
    },
    getDomNodeCount() {
      return instance.getDomCount?.() ?? container.querySelectorAll('*').length;
    },
  };
}
