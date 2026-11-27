---
title: "Placid — Capability Extraction Stage 1 Closure & Acceptance Report"
status: "completed"
created: 2026-11-25
scope: "Stage 1 Closure (Provenance, Package Consumption, Security/API Contracts, Visual Walkthrough, Analysis Coverage)"
---

# Placid — Capability Extraction Stage 1 Closure Report

## 1. Snapshot Provenance Contract

Every graph extraction produced by [`runExtractionPipeline`](file:///c:/projects/placid/src/pipeline/cli.ts) constructs and persists a companion sidecar manifest (`graph-<targetId>.provenance.json`) alongside the LinkML-validated `CodeGraphDocument` (`graph-<targetId>.json`). Keeping the provenance manifest as a cryptographically linked sidecar (`graphArtifact` + `graphSha256`) preserves strict LinkML `additionalProperties: false` schema conformance on `CodeGraphDocument` while binding every graph output to its exact source snapshot.

### Contract Fields (`SnapshotProvenanceManifest` in [`src/pipeline/provenance.ts`](file:///c:/projects/placid/src/pipeline/provenance.ts))

| Field | Description | Live Verification (`target=full`) |
| :--- | :--- | :--- |
| `schemaVersion` | Provenance manifest schema version | `"1.0.0"` |
| `generatedAt` | UTC ISO-8601 extraction timestamp | `"2026-11-25T16:38:41.828Z"` |
| `repoRoot` | Canonical POSIX path of repository root (`fs.realpathSync`) | `"C:/projects/placid"` |
| `targetId` | Policy target slice ID | `"full"` |
| `policyVersion` / `policyHash` | Policy contract version (`"1.0.0"`) + SHA-256 of active target, analyzers, ontology, and storage backend | `"3a09206941527d1f5c08ab92fda66589a7070aabab77e98cb40e68ad5dc78a25"` |
| `graphArtifact` / `graphSha256` | Linked output filename and SHA-256 digest computed after writing the artifact | `"graph-full.json"` (`e1d5dd34...bfe0f`) |
| `git.headCommit` / `headBranch` | Git HEAD SHA-1 (`git rev-parse HEAD`) and branch | `4a2fe9d9c504cd06674ed11b981a9d302279a5a8` (`main`) |
| `git.dirty` / `trackedModified` / `includedUntracked` | Exact dirty status, tracked modified files, and included untracked files inside `target.paths` | `dirty: true`, `4` tracked modified, tracked + untracked listed cleanly |
| `git.excludedGeneratedPaths` | Explicit record of excluded generated/cache/output directories encountered during walk | Excludes `.tmp`, `dist`, `node_modules`, `.venv`, `__pycache__`, `.pytest_cache`, `.git`, and custom `outDir` |
| `git.submodules` | Gitlink / submodule entries (`git submodule status` + `git ls-files --stage` mode `160000`) | `[]` on Placid; flagged/rejected in fixture test |
| `git.unsupportedInputs` | Records of Git LFS filters/pointers, custom `.gitattributes` `filter=`, submodules, or escaping symlinks | `[]` on Placid; flagged/rejected in fixture tests |
| `inputCount` / `inputDigestSha256` / `inputFiles[]` | Per-file `{ path, status, sha256, bytes }` list plus deterministic SHA-256 across all sorted inputs | `106` inputs, `9e4bf05e...b3cc21` |
| `toolVersions[]` | Resolved versions and enabled/available flags for `node`, `ajv`, `@sourcegraph/scip-typescript` / `typescript`, `dependency-cruiser`, `web-tree-sitter`, `joern`, `codeql` | Recorded (`node v24.22.3`, `scip 0.6.2`, `ajv 8.20.0`, `dependency-cruiser` disabled) |
| `supportedStatus` / `supportReasons` | `"supported" | "degraded" | "unsupported"` classification; unsupported inputs throw `UnsupportedRepositoryInputError` (HTTP `422`) when `rejectUnsupported !== false` | `"supported"` (with explicit note that `dependency-cruiser` is disabled) |

### Supported vs Unsupported Input Rules
- **Supported**: Normal workspace files inside `target.paths` (tracked, modified, or untracked) excluding generated output paths (`.tmp/`, `dist/`, `node_modules/`, `.venv/`, `__pycache__/`, `.git/`, and configured `outDir`).
- **Degraded**: Non-Git directories (missing commit history / dirty state tracking).
- **Unsupported (Rejected by Default)**:
  - Git LFS pointer blobs (`version https://git-lfs.github.com/spec/v1`) or `.gitattributes` / `.git/info/attributes` `filter=lfs`.
  - Custom `.gitattributes` smudge/clean filters (`filter=<name>`).
  - Uninitialized, unsupported, or in-scope Git submodules (`mode 160000` / `git submodule status`).
  - Symlinks resolving outside `canonicalRoot` (`symlink-escape`).

**Verification Evidence**: `src/pipeline/__tests__/provenance.test.ts` (4/4 Vitest tests passed) + live `pnpm run extract` producing [graph-full.provenance.json](file:///c:/projects/placid/.tmp/graph-output/graph-full.provenance.json).

---

## 2. Independent Package Consumption Evidence

Fixed build order in [`package.json`](file:///c:/projects/placid/package.json) (`"build": "vite build && tsc -p tsconfig.pipeline.json"`) and removed `composite: true` from [`tsconfig.pipeline.json`](file:///c:/projects/placid/tsconfig.pipeline.json) so `dist/` consistently retains both the built viewer assets and compiled `.js` / `.d.ts` library entrypoints.

Verified via [`src/pipeline/__tests__/packageConsumption.test.ts`](file:///c:/projects/placid/src/pipeline/__tests__/packageConsumption.test.ts):
1. **Compiled Distribution Artifacts Exist**: `dist/index.js`, `dist/index.d.ts`, `dist/browser.js`, `dist/browser.d.ts`, `dist/deps/index.js`, `dist/deps/index.d.ts`.
2. **Browser Entrypoint Purity**: Static graph traversal across `dist/browser.js` and its transitive imports confirmed **zero** Node-only imports (`node:*`, `fs`, `path`, `crypto`, `child_process`, `http`, `sqlite`, `better-sqlite3`), and zero references to `viewer` or `rn-terrain`.
3. **Isolated Consumer Project (`fs.mkdtempSync`)**:
   - Staged only `{ package.json, dist/, ontology/ }` (omitting `src/`, viewer internals, `c:\x`, and `rn-terrain`).
   - Compiled `check-consumer.ts` under `moduleResolution: "NodeNext"` and `strict: true` with **no `paths` aliases** (`tsc -p tsconfig.json` exited `0`) importing `@intuitui-labs/placid`, `@intuitui-labs/placid/browser`, and `@intuitui-labs/placid/deps`.
   - Executed `run-consumer.mjs` in Node ESM exercising `projectGraphAtLevel`, `queryBlastRadius`, `findShortestPath`, `buildDependencyCapabilityIndex`, and `parseMinimumReleaseAgeConfig`, returning expected `{ rolledCount: 2, blastDownstream: ['src/lib/util.ts'], shortestFound: true, minAgeMinutes: 1440 }`.

---

## 3. Security & API Contracts Evidence

Hardened [`server/apiPlugin.ts`](file:///c:/projects/placid/server/apiPlugin.ts) and verified with HTTP end-to-end tests in [`server/__tests__/apiSecurity.test.ts`](file:///c:/projects/placid/server/__tests__/apiSecurity.test.ts) (4/4 tests passed):

- **Default Read-Only Source Editing Protection**:
  - `createGraphApiMiddleware(repoRoot)` defaults `readOnly` to `true` (`GET /api/runtime` exposes `{ readOnly: true, sourceEditingEnabled: false, artifactGenerationEnabled: true }`).
  - `PUT /api/file` and `POST /api/deps/apply` return HTTP `403` without mutating files.
  - Enabling mutations requires explicit server configuration (`{ readOnly: false }`, wired in `vite.config.ts` / `server/standalone.ts` only when `GRAPH_ALLOW_FILE_WRITE=true` or `GRAPH_ALLOW_MUTATIONS=true`).
- **Source Mutation vs Derived Artifact Generation**:
  - Keeping `readOnly: true` continues allowing derived extraction & validation artifacts (`POST /api/extract`, `POST /api/validate-shacl/:targetId`, `POST /api/extract-scip`) inside `<repoRoot>/.tmp/...` without modifying tracked source files.
- **Canonical Path Validation & Symlink Escape Rejection**:
  - `resolveSafeRepoPath()` validates null bytes, rejects absolute/UNC paths, resolves `canonicalRoot = fs.realpathSync(repoRoot)`, enforces lexical containment (`403` on `..` traversal), resolves `fs.realpathSync(lexicalPath)`, and blocks symlink/junction targets escaping `canonicalRoot` (`403`).
- **Repository-Scoped Extraction & Target Validation**:
  - Replaced stale `packages/core` default in `POST /api/extract-scip` with `src` and enforced `resolveSafeRepoPath(..., { allowRoot: true, allowDirectory: true })` (returns `403` on `../outside`).
  - Removed stale `'c:/x'` fallback in [`src/pipeline/cli.ts`](file:///c:/projects/placid/src/pipeline/cli.ts) (now defaults to `findPackageRoot()` / `GRAPH_TARGET_REPO`).
  - Enforced `TARGET_ID_REGEX = /^[a-zA-Z0-9_-]+$/` (`400 Bad Request`) on `/api/graph/:targetId`, `/api/provenance/:targetId`, `/api/extract?target=`, and `/api/validate-shacl/:targetId`.

---

## 4. Browser Walkthrough (`http://localhost:4310/`)

Executed live headless Chrome walkthroughs via `agent-browser` against the running Vite dev server (`pnpm --dir C:\projects\placid dev`):

| Check | Outcome | Observed Evidence / Notes |
| :--- | :--- | :--- |
| Initial graph load & count match | **Pass** | UI rendered `2361 nodes · 6731 edges` (Toolbar) and `Target: full`, `Nodes: 2361`, `Edges: 6731` (Inspector), matching `GET /api/graph/full` (`2361` nodes, `6731` edges). |
| No stale `c:\x` graph | **Pass** | Provenance `repoRoot: "C:/projects/placid"`, `targetId: "full"`, `0` occurrences of `c:\x` or `@repo/` in rendered graph output. |
| Renderer switching (`DSM Matrix`, `3D Tiered`, `Cards (ELK)`, `AntV G6`, `Swimlanes`) | **Pass** | Switched without console/page errors across `DSM Matrix`, `3D Tiered`, `Cards (ELK)`, `AntV G6`, `Swimlanes`. |
| Renderer switching (`Cytoscape`) | **Fail** | Clicking `Cytoscape` threw uncaught page `TypeError: Cannot read properties of null (reading 'notify')` at `cytoscape.js` (`Core.endBatch`) invoked by `cytoscape-elk`. |
| Renderer switching (`System C4`) | **Unavailable** | `GET /api/system-c4` returned HTTP `500` (`Command "likec4" not found` / no `docs/architecture/model` in Placid). |
| Node selection & Relations / Source | **Pass** | Searching `src/pipeline/cli.ts` selected the node cleanly; Inspector displayed `Selected: src/pipeline/cli.ts`, `Tier: UNPLACED`, and `Relations (227)` (`Direct Outgoing (227)` SCIP `DEFINES`/`REFERENCES`). |
| Drill-down (`pkg:root` / `Cards (ELK)`) | **Degraded** | Clicking the `Cards (ELK)` node focused `📁 root` (`FolderSummary`), but showed `0 files` because `pkgOf()` groups by `packages/*` or `apps/*` while Placid uses `src/*` and `services/*`. |
| Blast radius (`Direct Incoming` / `Direct Outgoing`, depth `1-hop`..`3-hop`) | **Degraded** | Depth selector toggled (`3-hop`), `Direct Outgoing (227)` populated on file nodes, while `Direct Incoming` stayed `0` due to `dependency-cruiser` disabled (only unidirectional `file -> sym` edges exist). |
| Shortest path (`Path Finder`) | **Partial** | `file -> symbol` (`cli.ts` → `sym:...cli.ts/`) resolved `Path: 1 hops`; `file -> file` (`cli.ts` → `backends.ts`) reported `No directed path found.` due to missing `IMPORTS` edges (`import` layer unavailable). |
| Analysis refresh (`Re-Extract`) | **Pass** | Clicking `Re-Extract` triggered `POST /api/extract?target=full`, displayed loading status, and updated counts (`Extracted 2361 nodes · 6731 edges`) in ~15s. |
| Loading & error states visible | **Pass** | `[role="status"]` displayed `Re-extracting full monorepo...` during extraction; simulated HTTP `500` response rendered dismissible `[role="alert"]` (`Extraction error: Simulated extraction failure Dismiss`). |

---

## 5. Analysis Coverage Statement (`dependencyCruiser: false` vs SCIP)

Active extraction configuration in [`graph-policy.config.json`](file:///c:/projects/placid/graph-policy.config.json) enables `scip` (`@sourcegraph/scip-typescript`) and disables `dependencyCruiser`, `treeSitter`, `joern`, and `codeql`.

- **SCIP Symbol Intelligence (`scip` — Enabled)**:
  - Populates `GraphLayer.symbol` (`layer: 'symbol'`) with compiler-resolved `GraphNode` entries (`kind: 'file'` and `kind: 'symbol'`) and directed edges `file -> sym:...` (`relation: 'DEFINES' | 'REFERENCES'`, `confidence: 'exact'`).
  - Supports symbol definitions, file-to-symbol outbound references, symbol search (`SearchPalette`), file source viewing (`GET /api/file`), and 1-hop `file -> sym` navigation/paths.
- **`dependency-cruiser` Dependency Analysis (`dependencyCruiser.enabled: false` — Disabled)**:
  - Normally populates `GraphLayer.import` (`layer: 'import'`) with `file -> file` `IMPORTS` edges, package attribution (`packages/*` / `apps/*`), cycle flags (`circular: true`), and `.dependency-cruiser.cjs` rule violations (`rule_violation`).

### Layer & Capability Matrix

| Layer / Capability | Status | Explanation |
| :--- | :--- | :--- |
| `symbol` layer (`DEFINES`, `REFERENCES`) | **Available** | Active via `@sourcegraph/scip-typescript` (`2,361` nodes, `6,731` edges). |
| `import` layer (`IMPORTS`, `circular`, `rule_violation`) | **Unavailable** | `dependencyCruiser.enabled: false` emits zero `IMPORTS` edges, zero cycles, and zero architectural rule violations (`Cycles & Violations` view is empty). |
| `dataflow`, `controlflow`, `semantic` layers | **Unavailable** | `joern`, `codeql`, `treeSitter`, and `nvidiaAutoOntology` are `enabled: false`. |
| System C4 (`LikeC4`) | **Unavailable** | `likec4` CLI and `docs/architecture/model` are not installed/configured in Placid. |
| Inter-file `Path Finder` & Upstream Blast Radius | **Degraded** | SCIP edges are strictly `file -> symbol`, so transitive `file -> file` paths report `No directed path found.` and `Direct Incoming` on files is `0`. |
| Package Rollup / `Swimlanes` | **Degraded** | `getPkg()` / `pkgOf()` only partition `packages/*` and `apps/*` prefixes; Placid's `src/*` + `services/*` layout collapses into a single `pkg:root` card with `0` package-level edges. |

---

## 6. Stage 1 Acceptance Summary

- **Build & Type-Check**: `pnpm run build` (`vite build && tsc -p tsconfig.pipeline.json`) and `pnpm run check-types` (`tsc --noEmit`) passed with exit `0`.
- **Automated Test Suite**: `pnpm run test:ts` passed **8/8 Vitest files (23/23 tests)** plus `node src/perspectives/verify_perspectives.ts` (including new provenance, API security, and isolated distribution consumption suites).
- **Live Extraction**: `pnpm run extract` produced `graph-full.json` (`2,361` nodes, `6,731` edges) paired with `graph-full.provenance.json` (`supportedStatus: "supported"`, `inputCount: 106`).
- **Known Stage 1 Limitations Recorded**: (1) `Cytoscape` renderer throws `Cannot read properties of null (reading 'notify')` on Placid's graph; (2) `import` layer, cycles, rule violations, and inter-file blast-radius/shortest-path are degraded/unavailable while `dependency-cruiser` is disabled; (3) `System C4` requires `likec4`; (4) package-level rollup helpers still expect `packages/*` / `apps/*` prefixes (deferred out of Stage 1 scope).
