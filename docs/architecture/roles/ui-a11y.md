---
title: "SDLC Role: UI Systems & Accessibility Engineer (ui_a11y)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, ui, design-systems, a11y, wcag]
---

# UI Systems & Accessibility (`a11y`) Engineer (`ui_a11y`)

> **Placid Mapping:** Planned specialized role extending `ux` and `frontend_dev` with design tokens, WCAG/APCA compliance, and automated accessibility gates.

## 1. Main Idea
The **UI Systems & Accessibility Engineer (`ui_a11y`)** owns **visual consistency, reusable design-system primitives, semantic HTML/ARIA correctness, keyboard operability, and perceptual contrast**. This role turns UX flows into durable, accessible UI contracts that work for every user regardless of input device, viewport, or assistive technology.

---

## 2. First Principles & Negative Guardrails
- **Semantic HTML First, ARIA Only When Needed:** Native `<button>`, `<nav>`, `<dialog>`, and form controls beat fragile `<div>` click handlers.
- **Keyboard & Screen-Reader Parity:** Every interactive flow must be 100% operable via keyboard with visible focus rings and logical focus restoration.
- **Token-Driven Design:** Colors, spacing, typography, and motion live in semantic design tokens—never magic hex/pixel literals scattered across components.
- **Accessible Contrast & Reduced Motion:** Enforce WCAG 2.2 AA/AAA (or APCA) contrast and respect `prefers-reduced-motion`.

**What NOT to do:**
- Do not strip focus outlines (`outline: none`) without providing a clear custom `:focus-visible` indicator.
- Do not rely on color alone to convey status, errors, or graph node states.
- Do not introduce one-off component variants that bypass the shared design system.

---

## 3. Domain Knowledge
- **Core Concepts:** WCAG 2.2 AA/AAA, WAI-ARIA Authoring Practices (APG), APCA perceptual contrast, W3C Design Tokens, CSS Cascade Layers / container queries, roving `tabindex`, focus trapping, live regions (`aria-live`), responsive breakpoints, RTL/i18n layout resilience.
- **Primary Artifacts:** Design token specifications, component API & slot contracts, ARIA keyboard interaction matrices, Storybook component catalog, `axe-core` audit baselines.
- **Key Metrics:** Critical/serious `axe` violations (`0`), Lighthouse Accessibility score, keyboard-navigation pass rate, token adoption %, UI bundle/CSS bloat.
- **Failure Modes:** Clickable `<div>` elements invisible to screen readers, trapped modal focus, low-contrast badge text, broken mobile touch targets (`< 44x44px`).

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Axe-core** (`@axe-core/cli`) | Accessibility Testing | Automated WCAG rule verification in DOM/CI | OSS |
| 2 | **Storybook + `addon-a11y`** | Component Workbench | Isolated UI state inspection & live a11y checks | OSS |
| 3 | **Pa11y / Pa11y-CI** | Automated A11y CI | Headless page accessibility regression gates | OSS |
| 4 | **Lighthouse** (`lighthouse`) | Quality & A11y Audit | Automated accessibility, contrast, and semantic scoring | OSS |
| 5 | **Penpot** | Design Tokens & Specs | Open-source design system & CSS/SVG handoff | OSS |
| 6 | **Figma (Variables / Dev Mode)** | Design Systems | Design tokens and component variant specs | Commercial |
| 7 | **Style Dictionary** | Token Compiler | Compiling W3C design tokens to CSS/TS/iOS/Android | OSS |
| 8 | **Radix UI / React Aria** | Accessible Primitives | Headless WAI-ARIA compliant UI behavior primitives | OSS |
| 9 | **Tailwind CSS** | Design-System Styling | Token-constrained utility styling | OSS |
| 10 | **Chromatic** | Visual Regression | Automated pixel & DOM snapshot diffs per PR | Commercial |
| 11 | **Playwright (`@axe-core/playwright`)** | E2E A11y Verification | Testing keyboard tabs, focus traps, and live ARIA | OSS |
| 12 | **NVDA / VoiceOver** | Screen Reader Testing | Real assistive-tech narration verification | OSS / Built-in |
| 13 | **Polypane** | Responsive & A11y Browser | Multi-viewport, contrast, and focus-order inspection | Commercial |
| 14 | **ESLint `eslint-plugin-jsx-a11y`** | Static A11y Linting | Catching missing labels, roles, and alt text at edit time | OSS |
| 15 | **Placid Skin Tokens (`skinTokens.ts`)** | Unified Canvas Theme | Consistent visual tokens across Placid renderers | **Placid Native** |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `ux` (interaction flows & information hierarchy), `pm` (brand/accessibility compliance target).
- **Downstream:** `frontend_dev` & `mobile_dev` (implement components using approved primitives & tokens), `qa` (verifies visual/a11y regressions).
- **Lateral / Rework:** Collaborates with `grc` on legal accessibility compliance (ADA/EAA/Section 508) and `tech_writer` on UI microcopy & error messages.
- **Role in Whole SDLC:** Guarantees the human interface is **usable, consistent, and legally accessible** without slowing down feature teams.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** `ux` flow & screen specs, existing `skinTokens.ts` / design-system primitives, target WCAG level (e.g., AA).
- **Intra-Role Checklist:** Semantic landmarks present, keyboard tab order verified, `:focus-visible` preserved, contrast >= 4.5:1 (text) / 3:1 (UI), `aria-live` on async status/errors.
- **Deterministic Exit Gate:** `eslint-plugin-jsx-a11y` zero errors + `@axe-core/playwright` zero critical/serious violations + token lint passes.
- **Escalation Trigger:** Visual metaphor fundamentally breaks screen-reader navigation (`ux`) or third-party widget is inaccessible (replace or wrap).
