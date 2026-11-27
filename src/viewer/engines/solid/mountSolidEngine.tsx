/** @jsxImportSource @solidjs/web */
import { createSignal } from 'solid-js';
import { render } from '@solidjs/web';
import type { MountedEngineHandle, MountedEngineProps } from '../../../canvas-core';
import { SolidFlowEngine } from './SolidFlowEngine';

export function mountSolidEngine(container: HTMLElement, initialProps: MountedEngineProps): MountedEngineHandle {
  const [engineProps, setEngineProps] = createSignal<MountedEngineProps>(initialProps);
  const dispose = render(() => <SolidFlowEngine engineProps={engineProps} />, container);

  return {
    update(nextProps) {
      setEngineProps(nextProps);
    },
    destroy() {
      dispose();
    },
    getDomNodeCount() {
      return container.querySelectorAll('*').length;
    },
  };
}
