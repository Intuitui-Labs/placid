export type ArchitectureTierId = 'T0' | 'T1' | 'T2' | 'T3' | 'C' | 'T4' | 'T5' | 'F' | 'T6' | 'UNPLACED';

/**
 * Classifies a workspace file path into the monorepo's T0-T6 architectural tiers
 * (matching tooling/architecture-tiers.mjs).
 */
export function classifyFileTier(relPath: string): ArchitectureTierId {
  const p = relPath.replace(/\\/g, '/').toLowerCase();
  if (/\/(schema|contracts|types|tokens)\//.test(p) || /\.schema\.ts$/.test(p)) return 'T0';
  if (/\/ports?\//.test(p) || /\.port\.ts$/.test(p)) return 'T1';
  if (/\/(logic|domain|policies)\//.test(p)) return 'T2';
  if (/\/adapters?\//.test(p) || /\.adapter\.ts$/.test(p)) return 'T3';
  if (/\/(composition|di|container)\//.test(p)) return 'C';
  if (/\/store\//.test(p) || /store\.ts$/.test(p)) return 'T4';
  if (/\/hooks?\//.test(p) || /\/use[a-z0-9]+\.tsx?$/.test(p)) return 'T5';
  if (/\/(flows?|coordinators?)\//.test(p)) return 'F';
  if (/\/(components?|screens?|app|pages?|ui)\//.test(p) || /\.tsx$/.test(p)) return 'T6';
  return 'UNPLACED';
}
