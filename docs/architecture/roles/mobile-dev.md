---
title: "SDLC Role: Mobile & Edge Client Engineer (mobile_dev)"
status: "active"
created: 2026-11-27
updated: 2026-11-27
author: "Naveen"
scribe: "Antigravity"
tags: [role, sdlc, mobile, react-native, android, ios, offline]
---

# Mobile & Edge Client Engineer (`mobile_dev`)

> **Placid Mapping:** Planned specialized role for React Native / Android / iOS / offline-first mobile clients (complements workspace tooling such as `rn-terrain`, `tcdi-engine`, and `android-cli`).

## 1. Main Idea
The **Mobile & Edge Client Engineer (`mobile_dev`)** builds **offline-capable, battery- and memory-respecting native or cross-platform mobile applications**, bridging web/backend contracts with strict OS lifecycle, native module ABI, store compliance, and unreliable network realities.

---

## 2. First Principles & Negative Guardrails
- **Offline-First & Optimistic Queueing:** Local persistence and dead-letter/retry outboxes must survive intermittent connectivity and OS process kills.
- **Version-Grounded Native Dependencies:** Verify exact native ABI/Fabric/TurboModule compatibility (`New Architecture`, CocoaPods/Gradle) before upgrading packages.
- **60/120 FPS UI Thread Discipline:** Keep JS/main threads free of heavy parsing or synchronous storage I/O; offload to native threads/Worklets.
- **Platform Lifecycle & Store Policy Compliance:** Handle backgrounding, deep links, permissions, and App Store/Play Store privacy rules cleanly.

**What NOT to do:**
- Do not blindly bump native dependencies without checking native binary compatibility and Pod/Gradle builds.
- Do not store sensitive tokens in unencrypted `AsyncStorage`/`SharedPreferences` (use Keychain / EncryptedSharedPreferences).
- Do not ship blocking main-thread loops or unthrottled gesture/animation listeners.

---

## 3. Domain Knowledge
- **Core Concepts:** React Native New Architecture (Fabric, TurboModules, JSI), iOS UIKit/SwiftUI & Xcode signing, Android Jetpack/Gradle/NDK/ADB, offline SQLite/MMKV sync engines, deep linking/Universal Links, push notifications (APNs/FCM), OTA updates vs binary releases, app store review guidelines.
- **Primary Artifacts:** Mobile app screens & native bridges, offline sync outbox, Podfile/Gradle configs, signing/provisioning profiles, release builds (`.ipa`/`.aab`).
- **Key Metrics:** Crash-free sessions (`>= 99.9%`), cold start time, ANR/freeze rate, JS/UI FPS, binary size, OTA adoption rate.
- **Failure Modes:** Native build mismatch crashes on startup, stale offline sync conflicts, memory OOM kills on low-RAM Android devices, rejected store submissions.

---

## 4. Main 15 Tools

| # | Tool | Category | Purpose | Placid / OSS / Commercial |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **React Native / Expo** | Mobile Framework | Cross-platform iOS/Android app runtime & EAS builds | OSS / Commercial |
| 2 | **Android Studio / `android` CLI** | Android Toolchain | AVDs, Gradle builds, layout/UI inspection | Official / CLI |
| 3 | **Xcode / `xcodebuild`** | iOS Toolchain | Simulators, Swift/Obj-C builds, signing, & Instruments | Official |
| 4 | **ADB (`adb`)** | Device Debugging | Logcat capture, APK install, & device shell | Official |
| 5 | **Maestro** | Mobile E2E Testing | Declarative cross-platform UI flow testing | OSS |
| 6 | **Detox** | Gray-Box Mobile E2E | Synchronization-aware React Native E2E tests | OSS |
| 7 | **Sentry Mobile** | Crash & ANR Telemetry | Native + JS symbolicated crash & perf tracking | OSS / Commercial |
| 8 | **Flipper / Reactotron** | Mobile Inspector | Network, storage, & state inspection in dev | OSS |
| 9 | **Fastlane** | Mobile Release Automation | Code signing, screenshots, & TestFlight/Play uploads | OSS |
| 10 | **Gradle / CocoaPods** | Native Dependency Mgr | Resolving Android & iOS native binaries | OSS |
| 11 | **SQLite / WatermelonDB / MMKV** | Local Persistence | High-speed offline storage & sync primitives | OSS |
| 12 | **Perfetto / Android Profiler** | System Profiling | Tracing frame drops, memory, & wake locks | OSS / Official |
| 13 | **UniFFI (Mozilla)** | Cross-Platform Rust FFI | Sharing Placid Rust logic into Swift & Kotlin | OSS |
| 14 | **Shorebird / Expo Updates** | OTA Patches | Safe JS/Dart hotfix rollouts between store releases | Commercial / OSS |
| 15 | **TCDI Engine (`tcdi-engine`)** | Native Dependency Audit | Checking RN native version compatibility & crashes | Workspace Tool |

---

## 5. Relationships to Other Roles & Whole SDLC
- **Upstream:** `ux` & `ui_a11y` (mobile ergonomics, touch targets, Dynamic Type/TalkBack), `architect` & `backend_dev` (sync & pagination APIs).
- **Downstream:** `qa` (real-device & Maestro regression), `sec_eng` (mobile binary/storage hardening), `devops` (Fastlane/EAS store CI), `support_eng` (device-specific crash triage).
- **Lateral / Rework:** Requests compact/delta sync endpoints from `backend_dev` and offline-conflict rules from `ba`.
- **Role in Whole SDLC:** Extends the SDLC reliably onto **constrained, intermittently connected user devices**.

---

## 6. AI Agent Operating Envelope
- **Input Context Packet:** Target OS/RN versions (`package.json`, `Podfile`/`build.gradle`), native compatibility constraints, `ux` mobile flows, API sync contracts.
- **Intra-Role Checklist:** Exact dependency versions verified in `node_modules`/lockfile, offline/retry paths tested, secure keystore used for secrets, accessibility labels set.
- **Deterministic Exit Gate:** Type-check + JS bundle + native Gradle/Xcode check (or `tcdi_check_project`) + Maestro/unit tests pass.
- **Escalation Trigger:** Native ABI crash requiring native SDK upgrade, missing backend idempotency for offline queue (`backend_dev`), or App Store policy rejection (`grc`/`pm`).
