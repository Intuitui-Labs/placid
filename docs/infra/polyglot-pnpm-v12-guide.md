---
title: "Polyglot pnpm v12.21 Runbook (TypeScript + Python + Rust)"
status: "active"
created: 2026-11-20
updated: 2026-11-20
author: "Naveen"
scribe: "Antigravity"
tags: [infra, pnpm-12, polyglot, python, rust, typescript, catalog]
---

# Polyglot `pnpm v12.21` Runbook (TypeScript + Python + Rust)

Concise operational playbook for developing smoothly inside `E:\Unified-Agentic-Graph` without breaking lockfiles, duplicate virtual environments, or Windows toolchain paths.

---

## 1. The 5 Golden Mechanics of Polyglot `pnpm 12.21.0`

### Rule 1: Explicit Ecosystem Flags in `pnpm-workspace.yaml`
`pnpm` will only resolve Python (`pyproject.toml`) and Rust (`Cargo.toml`) crates when both flags are enabled at the workspace root:
```yaml
packages:
  - "packages/*"
  - "services/*"
  - "crates/*"

cargo:
  enabled: true

python:
  enabled: true
```

### Rule 2: Same-Drive Content-Addressable Store (`E:\.pnpm-store\v11`)
NTFS hard-links **cannot cross drive letters** (`C:` $\leftrightarrow$ `E:`).
* Because this repo sits on `E:\`, `pnpm` automatically selects **`E:\.pnpm-store\v11`** instead of `C:\Users\...\AppData\Local\pnpm\store\v11`.
* Heavy wheels (`duckdb-2.0.1-cp312-abi3-win_amd64.whl`, `zen_engine-2.1.8-cp38-abi3-win_amd64.whl`) and native binaries (`@typescript/typescript-win32-x64@7.0.2`) are stored **once** in `E:\.pnpm-store\v11` and hard-linked in milliseconds across projects.

### Rule 3: Let `pnpm install` Own `.venv`, `pylock.toml` & `.cargo`
* Running `pnpm install` at the root automatically parses `services/engine-py/pyproject.toml`, writes `services/engine-py/pylock.toml`, creates `services/engine-py/.venv`, and configures root `.cargo`.
* **Do NOT** create manual `uv venv` or `python -m venv` environments alongside `pnpm`-managed services, and never install project libraries into global `C:\Python314\Lib\site-packages` (which also throws `Access is denied` on system site-packages).

### Rule 4: Windows `cargo` PATH Requirement
When `cargo.enabled: true` is active, `pnpm install` invokes `cargo metadata` during workspace discovery.
* If `cargo` is not on your active terminal's `PATH`, prepend it before running `pnpm install`:
  ```powershell
  $env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
  pnpm --dir "E:\Unified-Agentic-Graph" install
  ```
* *Host Note:* On Windows without Visual Studio C++ Build Tools (`link.exe` / `msvcrt.lib`), use `cargo check --tests` for Rust type/borrow verification, or add `rustup target add x86_64-pc-windows-gnu` for standalone test linking.

### Rule 5: Supply-Chain Hardening & TS 7 (`tsgo`) Overrides (Pattern from `C:\x`)
From `C:\x\pnpm-workspace.yaml` and `C:\x\docs\architecture\2026-10-10-pnpm-v12-and-sovereign-skills-infrastructure-ledger.md`:
* **Single Source of Truth (`catalog:`):** Define shared package ranges once in `pnpm-workspace.yaml` (`typescript`, `@xyflow/react`, `react`) and reference `"catalog:"` in every `package.json`.
* **24h Supply-Chain Quarantine (Recommended for Prod):** Add `minimumReleaseAge: 1440` with explicit `minimumReleaseAgeExclude` waivers and lock down postinstall scripts via `allowBuilds` (Cargo `1.100.0` offers the equivalent `min-publish-age`).
* **TypeScript 7 (`tsgo`) Legacy Tool Overrides:** TypeScript `7.0.2` omits the legacy JS compiler API until `7.1` stabilizes. If adding AST-based JS tools (`eslint`, `typescript-eslint`, `dependency-cruiser`), keep the repo building on TS 7 while overriding their nested dependency via `"npm:@typescript/typescript6@^6.0.2"`.

---

## 2. Day-to-Day Developer Command Reference

| Action | PowerShell Command | Notes |
| :--- | :--- | :--- |
| **Install / Sync All 3 Ecosystems** | `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"; pnpm --dir "E:\Unified-Agentic-Graph" install` | Updates `pnpm-lock.yaml`, `pylock.toml`, `.venv`, and Cargo discovery. |
| **Run All Workspace Checks** | `pnpm --dir "E:\Unified-Agentic-Graph" run test:all` | Runs `test:rust` $\rightarrow$ `test:py` $\rightarrow$ `test:ts`. |
| **Python Backend Tests Only** | `pnpm --filter @unified/engine-py test` | Runs `pytest` inside `pnpm`-managed `services/engine-py/.venv`. |
| **TypeScript Check (UTF-8 Output)** | `pnpm --dir "E:\Unified-Agentic-Graph\packages\ui-perspectives" exec tsc --noEmit 2>&1 \| Out-File -FilePath "E:\Unified-Agentic-Graph\packages\ui-perspectives\tsc_output.txt" -Encoding utf8; Get-Content "E:\Unified-Agentic-Graph\packages\ui-perspectives\tsc_output.txt"` | Captures native `tsgo` (`7.0.2`) output in UTF-8 text in the same command. |
| **Add Python Dep (No Manual Pip)** | Edit `services/engine-py/pyproject.toml` or run `pnpm --filter @unified/engine-py add pypi:<pkg>` | Keeps `pylock.toml` and `E:\.pnpm-store\v11` in sync. |
