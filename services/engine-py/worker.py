"""
Python Compute Worker for Placid Meta-Atlas
=========================================
Invoked on-demand by the Bun primary spine for Python-exclusive engines:
  1. `shacl`    -> pySHACL validation over RDF Turtle + LinkML/meta SHACL shapes
  2. `simulate` -> PySD XMILE ODE simulation + micro-vs-macro coarse-graining divergence check

Usage:
  python worker.py shacl --data <data.ttl> --shapes <shapes.ttl>
  python worker.py simulate --model <model.xmile> --params '{"Supplier_Lead_Time": 8}'
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


def run_shacl(data_path: Path, shapes_path: Path) -> dict[str, Any]:
    import pyshacl
    import rdflib

    data_graph = rdflib.Graph().parse(str(data_path), format="turtle")
    shacl_graph = rdflib.Graph().parse(str(shapes_path), format="turtle")
    conforms, results_graph, results_text = pyshacl.validate(
        data_graph,
        shacl_graph=shacl_graph,
        inference="rdfs",
        abort_on_first=False,
        meta_shacl=False,
        advanced=True,
    )

    violations: list[dict[str, str]] = []
    sh = rdflib.Namespace("http://www.w3.org/ns/shacl#")
    for res in results_graph.subjects(rdflib.RDF.type, sh.ValidationResult):
        focus = results_graph.value(res, sh.focusNode)
        msg = results_graph.value(res, sh.resultMessage)
        sev = results_graph.value(res, sh.resultSeverity)
        violations.append(
            {
                "focusNode": str(focus) if focus else "",
                "severity": str(sev).split("#")[-1] if sev else "Violation",
                "message": str(msg) if msg else "SHACL constraint failed",
            }
        )

    return {
        "ok": True,
        "conforms": bool(conforms),
        "violationCount": len(violations),
        "violations": violations,
        "resultsText": results_text,
    }


def run_simulate(model_path: Path, params: dict[str, float]) -> dict[str, Any]:
    import pysd

    stock_keys = {"Inventory_On_Hand", "Backorder_Queue", "Operating_Cash_Reserve"}
    macro_params = {k: v for k, v in params.items() if k not in stock_keys}
    macro_init_stocks = {k: v for k, v in params.items() if k in stock_keys}

    model = pysd.read_xmile(str(model_path))
    macro_df = model.run(
        params=macro_params or None,
        initial_condition=(0, macro_init_stocks) if macro_init_stocks else "original",
    )

    # Micro-vs-macro coarse-graining validity check:
    # Split initial stocks & demand across 2 heterogeneous cohorts (60/40) and sum vs. macro run.
    cohort_params_a: dict[str, float] = dict(macro_params)
    cohort_params_b: dict[str, float] = dict(macro_params)
    cohort_init_a: dict[str, float] = {}
    cohort_init_b: dict[str, float] = {}

    if "Demand_Rate" in macro_df.columns:
        base_demand = float(macro_params.get("Demand_Rate", macro_df["Demand_Rate"].iloc[0]))
        cohort_params_a["Demand_Rate"] = base_demand * 0.6
        cohort_params_b["Demand_Rate"] = base_demand * 0.4
    if "Target_Stock" in macro_df.columns:
        base_target = float(macro_params.get("Target_Stock", macro_df["Target_Stock"].iloc[0]))
        cohort_params_a["Target_Stock"] = base_target * 0.6
        cohort_params_b["Target_Stock"] = base_target * 0.4

    for sk in stock_keys:
        if sk in macro_df.columns:
            base_val = float(macro_init_stocks.get(sk, macro_df[sk].iloc[0]))
            cohort_init_a[sk] = base_val * 0.6
            cohort_init_b[sk] = base_val * 0.4

    micro_a = pysd.read_xmile(str(model_path)).run(
        params=cohort_params_a or None,
        initial_condition=(0, cohort_init_a) if cohort_init_a else "original",
    )
    micro_b = pysd.read_xmile(str(model_path)).run(
        params=cohort_params_b or None,
        initial_condition=(0, cohort_init_b) if cohort_init_b else "original",
    )

    key_cols = [
        c
        for c in ("Inventory_On_Hand", "Backorder_Queue", "Operating_Cash_Reserve", "Replenishment_Rate", "Fulfillment_Rate")
        if c in macro_df.columns
    ]
    if not key_cols:
        key_cols = [c for c in macro_df.columns if c not in ("INITIAL TIME", "FINAL TIME", "TIME STEP", "SAVEPER")][:5]

    series: dict[str, list[float]] = {}
    final_values: dict[str, float] = {}
    for col in key_cols:
        vals = [round(float(x), 3) for x in macro_df[col].tolist()]
        series[col] = vals
        final_values[col] = vals[-1] if vals else 0.0

    max_rel_div = 0.0
    if "Inventory_On_Hand" in macro_df.columns:
        for m_val, a_val, b_val in zip(
            macro_df["Inventory_On_Hand"].tolist(),
            micro_a["Inventory_On_Hand"].tolist(),
            micro_b["Inventory_On_Hand"].tolist(),
        ):
            denom = max(abs(float(m_val)), 1.0)
            div = abs(float(m_val) - (float(a_val) + float(b_val))) / denom
            if div > max_rel_div:
                max_rel_div = div

    return {
        "ok": True,
        "model": model_path.name,
        "params": params,
        "times": [round(float(t), 3) for t in macro_df.index.tolist()],
        "series": series,
        "finalValues": final_values,
        "coarseGraining": {
            "checkedVariable": "Inventory_On_Hand" if "Inventory_On_Hand" in macro_df.columns else (key_cols[0] if key_cols else "none"),
            "maxRelativeDivergence": round(max_rel_div, 5),
            "validWithinTolerance": max_rel_div <= 0.15,
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Placid Python compute worker")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_shacl = sub.add_parser("shacl")
    p_shacl.add_argument("--data", required=True)
    p_shacl.add_argument("--shapes", required=True)

    p_sim = sub.add_parser("simulate")
    p_sim.add_argument("--model", required=True)
    p_sim.add_argument("--params", default="{}")

    args = parser.parse_args()
    if args.cmd == "shacl":
        out = run_shacl(Path(args.data), Path(args.shapes))
    elif args.cmd == "simulate":
        params = json.loads(args.params or "{}")
        out = run_simulate(Path(args.model), {str(k): float(v) for k, v in params.items()})
    else:
        raise ValueError(f"Unknown command: {args.cmd}")

    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        raise SystemExit(1)
