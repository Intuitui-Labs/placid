from __future__ import annotations

from pathlib import Path
from worker import run_shacl, run_simulate

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_run_shacl_validates_business_erp_and_detects_missing_label(tmp_path: Path) -> None:
    shapes = REPO_ROOT / "ontology" / "meta-constraints.shacl.ttl"
    assert shapes.exists()

    valid_ttl = tmp_path / "valid.ttl"
    valid_ttl.write_text(
        '@prefix pmk: <https://w3id.org/polymath/meta-kernel#> .\n'
        'pmk:sampleHolon a pmk:Holon ; pmk:id "sample_holon" ; pmk:label "Sample Holon" ; pmk:rung_id "enterprise" .\n',
        encoding="utf-8",
    )
    res_ok = run_shacl(valid_ttl, shapes)
    assert res_ok["ok"] is True
    assert res_ok["conforms"] is True

    bad_ttl = tmp_path / "bad.ttl"
    bad_ttl.write_text(
        '@prefix pmk: <https://w3id.org/polymath/meta-kernel#> .\n'
        'pmk:badHolon a pmk:Holon ; pmk:id "bad_holon" .\n',
        encoding="utf-8",
    )
    res_bad = run_shacl(bad_ttl, shapes)
    assert res_bad["ok"] is True
    assert res_bad["conforms"] is False
    assert res_bad["violationCount"] >= 1


def test_run_simulate_executes_pysd_xmile_coarse_graining() -> None:
    xmile = REPO_ROOT / "ontology" / "packs" / "business-erp" / "erp_dynamics.xmile"
    assert xmile.exists()

    result = run_simulate(xmile, {"Supplier_Lead_Time": 5.0, "Demand_Rate": 35.0})
    assert result["ok"] is True
    assert len(result["times"]) >= 2
    assert "Inventory_On_Hand" in result["finalValues"]
    assert "coarseGraining" in result
    assert "validWithinTolerance" in result["coarseGraining"]
