import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ZenEngine } from '@gorules/zen-engine';

export interface VerifierRunResult {
  verifier: 'cue' | 'alloy' | 'shacl' | 'jdm' | 'pysd';
  passed: boolean;
  summary: string;
  details: Record<string, unknown>;
}

function resolveBin(repoRoot: string, cmd: string): string[] {
  const which = Bun.which(cmd);
  if (which) return [which];
  const mise = Bun.which('mise');
  if (mise) return [mise, 'exec', '--', cmd];
  return [cmd];
}

function resolvePythonExe(repoRoot: string): string {
  const winVenv = path.join(repoRoot, 'services', 'engine-py', '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return winVenv;
  const nixVenv = path.join(repoRoot, 'services', 'engine-py', '.venv', 'bin', 'python');
  if (fs.existsSync(nixVenv)) return nixVenv;
  return Bun.which('python') ?? 'python';
}

export async function runCueCheck(
  repoRoot: string,
  cueRelPath: string,
  overrideCueSnippet?: string
): Promise<VerifierRunResult> {
  const absCue = path.resolve(repoRoot, cueRelPath);
  if (!fs.existsSync(absCue)) {
    return { verifier: 'cue', passed: false, summary: `Missing CUE file: ${cueRelPath}`, details: {} };
  }

  const files = [absCue];
  let tmpOverrideDir: string | null = null;
  if (overrideCueSnippet && overrideCueSnippet.trim().length > 0) {
    tmpOverrideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-cue-'));
    const overrideFile = path.join(tmpOverrideDir, 'override.cue');
    fs.writeFileSync(overrideFile, overrideCueSnippet, 'utf8');
    files.push(overrideFile);
  }

  try {
    const cmd = [...resolveBin(repoRoot, 'cue'), 'vet', ...files];
    const proc = Bun.spawn(cmd, { cwd: repoRoot, stdout: 'pipe', stderr: 'pipe' });
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    const passed = code === 0;
    return {
      verifier: 'cue',
      passed,
      summary: passed ? `CUE lattice unified cleanly (${path.basename(absCue)})` : `CUE conflict: ${stderr.trim() || stdout.trim()}`,
      details: { exitCode: code, stdout: stdout.trim(), stderr: stderr.trim() },
    };
  } finally {
    if (tmpOverrideDir) {
      fs.rmSync(tmpOverrideDir, { recursive: true, force: true });
    }
  }
}

export async function runAlloyCheck(repoRoot: string, alsRelPath: string): Promise<VerifierRunResult> {
  const absAls = path.resolve(repoRoot, alsRelPath);
  const jarPath = path.join(repoRoot, '.tools', 'alloy', 'org.alloytools.alloy.dist.jar');
  if (!fs.existsSync(absAls)) {
    return { verifier: 'alloy', passed: false, summary: `Missing Alloy spec: ${alsRelPath}`, details: {} };
  }
  if (!fs.existsSync(jarPath)) {
    return { verifier: 'alloy', passed: false, summary: `Missing Alloy JAR at ${jarPath}`, details: {} };
  }

  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-alloy-'));
  try {
    // Do not pass wildcard `-c *`: Java's Windows CRT expands `*` into workspace filenames.
    // Omitting `-c` executes all commands declared in the .als module.
    const cmd = [...resolveBin(repoRoot, 'java'), '-jar', jarPath, 'exec', '-f', '-o', outDir, absAls];
    const proc = Bun.spawn(cmd, { cwd: repoRoot, stdout: 'pipe', stderr: 'pipe' });
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);

    const receiptPath = path.join(outDir, 'receipt.json');
    let receipt: Record<string, unknown> | null = null;
    const commandResults: Array<{ command: string; type: string; sat: boolean }> = [];
    let passed = code === 0;

    if (fs.existsSync(receiptPath)) {
      receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8')) as Record<string, unknown>;
      const cmds =
        (receipt.commands as Record<
          string,
          { name?: string; type?: string; solution?: unknown[] }
        >) ?? {};
      for (const [key, entry] of Object.entries(cmds)) {
        const name = entry.name ?? key;
        const cmdType = entry.type ?? 'check';
        const sat = Array.isArray(entry.solution) && entry.solution.length > 0;
        commandResults.push({ command: name, type: cmdType, sat });
        // For `check` assertions, SAT means a counterexample was found (failure!)
        // For `run` predicates, UNSAT means unsatisfiable (failure!)
        if ((cmdType === 'check' && sat) || (cmdType === 'run' && !sat)) {
          passed = false;
        }
      }
    } else {
      passed = false;
    }

    return {
      verifier: 'alloy',
      passed,
      summary: passed
        ? `Alloy bounded check passed (${commandResults.length} commands, 0 counterexamples)`
        : `Alloy check failed or counterexample found`,
      details: {
        exitCode: code,
        commands: commandResults,
        stdout: stdout.trim().slice(0, 600),
        stderr: stderr.trim().slice(0, 600),
      },
    };
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

export async function runZenJdmCheck(
  repoRoot: string,
  jdmRelPath: string,
  payload: Record<string, unknown>
): Promise<VerifierRunResult> {
  const absJdm = path.resolve(repoRoot, jdmRelPath);
  if (!fs.existsSync(absJdm)) {
    return { verifier: 'jdm', passed: false, summary: `Missing JDM file: ${jdmRelPath}`, details: {} };
  }

  const content = fs.readFileSync(absJdm);
  const engine = new ZenEngine();
  const decision = engine.createDecision(content);
  const evaluated = await decision.evaluate(payload);
  return {
    verifier: 'jdm',
    passed: Boolean(evaluated.result),
    summary: `GoRules zen-engine decision: ${JSON.stringify(evaluated.result)}`,
    details: { result: evaluated.result, performance: evaluated.performance },
  };
}

export async function runPyShaclCheck(
  repoRoot: string,
  turtleContent: string,
  shapesRelPath: string
): Promise<VerifierRunResult> {
  const shapesAbs = path.resolve(repoRoot, shapesRelPath);
  const workerPath = path.join(repoRoot, 'services', 'engine-py', 'worker.py');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'placid-shacl-'));
  const dataPath = path.join(tmpDir, 'pack.ttl');
  fs.writeFileSync(dataPath, turtleContent, 'utf8');

  try {
    const pyExe = resolvePythonExe(repoRoot);
    const proc = Bun.spawn([pyExe, workerPath, 'shacl', '--data', dataPath, '--shapes', shapesAbs], {
      cwd: repoRoot,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    if (code !== 0) {
      return {
        verifier: 'shacl',
        passed: false,
        summary: `pySHACL worker error: ${stderr.trim()}`,
        details: { exitCode: code, stderr: stderr.trim() },
      };
    }
    const parsed = JSON.parse(stdout) as { conforms: boolean; violationCount: number; violations: unknown[]; resultsText: string };
    return {
      verifier: 'shacl',
      passed: parsed.conforms,
      summary: parsed.conforms
        ? 'pySHACL validation conforms (0 violations)'
        : `pySHACL reported ${parsed.violationCount} violation(s)`,
      details: parsed,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function runPySdSimulation(
  repoRoot: string,
  modelRelPath: string,
  params: Record<string, number>
): Promise<VerifierRunResult & { simulation?: Record<string, unknown> }> {
  const modelAbs = path.resolve(repoRoot, modelRelPath);
  const workerPath = path.join(repoRoot, 'services', 'engine-py', 'worker.py');
  if (!fs.existsSync(modelAbs)) {
    return { verifier: 'pysd', passed: false, summary: `Missing XMILE model: ${modelRelPath}`, details: {} };
  }

  const pyExe = resolvePythonExe(repoRoot);
  const proc = Bun.spawn([pyExe, workerPath, 'simulate', '--model', modelAbs, '--params', JSON.stringify(params)], {
    cwd: repoRoot,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  if (code !== 0) {
    return {
      verifier: 'pysd',
      passed: false,
      summary: `PySD simulation error: ${stderr.trim()}`,
      details: { exitCode: code, stderr: stderr.trim() },
    };
  }
  const parsed = JSON.parse(stdout) as Record<string, unknown> & {
    coarseGraining?: { maxRelativeDivergence?: number; validWithinTolerance?: boolean };
  };
  const validCg = Boolean(parsed.coarseGraining?.validWithinTolerance ?? true);
  return {
    verifier: 'pysd',
    passed: validCg,
    summary: `PySD simulated ${modelRelPath} (coarse-grain max diff=${parsed.coarseGraining?.maxRelativeDivergence ?? 0})`,
    details: parsed,
    simulation: parsed,
  };
}
