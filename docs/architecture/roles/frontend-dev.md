---
title: "SDLC Role: Frontend & Web Client Engineer (frontend_dev)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, frontend, react, web, state]
---

# Frontend & Web Client Engineer (`frontend_dev`)

> **Placid Mapping:** Maps to [`src/viewer/`](../../../src/viewer/), [`src/perspectives/`](../../../src/perspectives/), [`src/canvas-core/`](../../../src/canvas-core/), and [`src/mcp-app/`](../../../src/mcp-app/).

## 1. Main Idea
The **Frontend & Web Client Engineer (`frontend_dev`)** builds **responsive, accessible, resilient web interfaces and client state machines** connecting `ux`/`ui_a11y` designs to `backend_dev` APIs—keeping browser bundles pure, state predictable, and high-density visualizations smooth.

---

## 2. First Principles & Negative Guardrails
- **Browser-Pure Entrypoints:** Never import Node/OS-only modules into client bundles (verified in Placid via `packageConsumption.test.ts`).
- **Explicit Client State Machines:** Model multi-step flows, optimistic updates, SSE streams, loading/error/empty states explicitly instead of tangled `useEffect` flags.
- **Performance Budgets & Tiered Rendering:** Use virtualized/canvas/WebGL renderers for large graphs (>300 nodes) and lazy-load heavy views.
- **Fidelity to Design & Accessibility Contracts:** Use shared tokens and accessible primitives rather than ad-hoc styles or `<div>` buttons.

**What NOT to do:**
- Do not duplicate backend validation/business rules as the sole security boundary in the browser.
- Do not swallow API errors silently without user-visible dismissible alerts and recovery actions.
- Do not introduce memory leaks (unclosed `EventSource`/WebSocket listeners or detached DOM refs).

---

## 3. Domain Knowledge
- **Core Concepts:** React 19 / Solid / Svelte rendering models, XState client statecharts, Vite/Rollup/Rolldown code-splitting, SSE/WebSocket real-time sync, Core Web Vitals (LCP, INP, CLS), DOM vs Canvas/WebGL scaling (`@xyflow/react` vs `AntV G6` / `Cytoscape`), client caching, XSS/CSP safety.
- **Primary Artifacts:** UI components, state machines, typed API client adapters, Vite build configs, component & E2E Playwright specs.
- **Key Metrics:** Bundle chunk sizes, LCP/INP, FPS on graph interactions, `tsc` + Vite build exit `0`, zero uncaught console/page errors, E2E pass rate.
- **Failure Modes:** Uncaught `TypeError` on renderer switch, memory leaks from uncleaned subscriptions, Node imports leaking into browser builds, blocking main thread on large JSON/graphs.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **React 19** (`react`) | UI Framework | Declarative component tree & concurrent UI | **OSS (Integrated)** |
| 2 | **Vite** (`vite`) | Frontend Bundler | Fast HMR dev server, proxy, & code-splitting builds | **OSS (Integrated)** |
| 3 | **TypeScript (`tsc`)** | Type Checking | End-to-end typed props, state, & API payloads | **OSS (Integrated)** |
| 4 | **XState** (`xstate`) | Client Statecharts | Deterministic UI navigation & multi-step state flows | **OSS (Integrated)** |
| 5 | **React Flow (`@xyflow/react`)** | Operational Canvas | Interactive workflow/swimlane node diagrams | **OSS (Integrated)** |
| 6 | **AntV G6 / Cytoscape.js** | High-Density Canvas | Rendering 500–10,000+ graph nodes smoothly | **OSS (Integrated)** |
| 7 | **ELK (`elkjs`)** | Graph Layout | Automated hierarchical & orthogonal node layout | **OSS (Integrated)** |
| 8 | **Playwright** | Browser E2E | Automated real-browser interaction & regression tests | OSS |
| 9 | **Testing Library + Vitest** | Component Tests | User-centric DOM unit/integration testing | **OSS (Integrated)** |
| 10 | **Storybook** | Component Sandbox | Developing & verifying isolated UI states | OSS |
| 11 | **Chrome DevTools / Lighthouse** | Perf & Memory Audit | Profiling LCP, INP, heap snapshots, & bundles | Built-in / OSS |
| 12 | **ESLint + Prettier / Biome** | Lint & Format | Enforcing React hooks rules & code hygiene | OSS |
| 13 | **MCP Ext-Apps (`@modelcontextprotocol/ext-apps`)** | Embedded Agent UI | Rendering Placid Workbench inside MCP chat hosts | **OSS (Integrated)** |
| 14 | **CodeMirror (`@uiw/react-codemirror`)** | Code / Query Editors | Embedded syntax-highlighted source & SPARQL editing | **OSS (Integrated)** |
| 15 | **Placid Canvas Core (`src/canvas-core/`)** | Shared Canvas Layer | Unified skin tokens, layout, & Mermaid adapters | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `ux` (wireframes & XState flows), `ui_a11y` (tokens & ARIA specs), `backend_dev` (API/SSE contracts), `architect` (frontend module boundaries).
- **Downstream:** `qa` (E2E browser walkthroughs), `perf_eng` (LCP/memory profiling), `sec_eng` (XSS/CSP checks), `devops` (static asset builds).
- **Lateral / Rework:** Flags missing API fields/error codes to `backend_dev` and unreachable UX edge states to `ux`.
- **Role in Whole SDLC:** Delivers the **human cockpit**—making complex system state legible, interactive, and error-proof.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** `ux` flow & states, `ui_a11y` tokens/ARIA requirements, `backend_dev` API/SSE types, target Vite/TS config.
- **Intra-Role Checklist:** All UI states handled (`loading`/`empty`/`error`/`ready`), zero Node imports in browser entrypoint, keyboard & ARIA preserved, subscriptions cleaned up.
- **Deterministic Exit Gate:** `pnpm run check-types` + `pnpm run build` + component/Playwright browser tests pass with zero uncaught console/page errors.
- **Escalation Trigger:** API contract lacks needed pagination/error payload (`backend_dev`), or graph scale exceeds DOM renderer threshold (`architect`).
