# Placid Archive (Retired / Non-Active Subsystems)

Files in this directory were **archived rather than deleted** during architectural consolidation:

- `archive/legacy-rust/` — Unused pure-Rust crate (`crates/core-rust`), `Cargo.toml`, `.cargo/`, and `target/`. Zero TypeScript, Bun, Vite, MCP, or Python code called or built Rust at runtime.
- `archive/legacy-engine-py/` — Legacy 6-station Python FastAPI + LangGraph server (`app.py`, `server.py`, `workflow/factory_graph.py`, `core/models.py`, `roles/`, `static/`, and old integration scripts). Active Python runtime is slimmed down to `services/engine-py/worker.py` (`pyshacl`, `rdflib`, `pysd`, `linkml`), invoked on-demand by `src/server-bun/verifiers.ts` and `scripts/compile-ontology.ps1`.
