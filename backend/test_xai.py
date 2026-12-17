"""End-to-end verification of LIME explainability, 'What Changed?' counterfactuals, and XAI experiments."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient

from app import app


def main() -> None:
    with TestClient(app) as client:
        # 1. On-demand LIME + intrinsic linear + phrase ablation
        r_exp = client.post(
            "/api/xai/explain",
            json={
                "text": "Live 11kV wire snapped and is sparking outside Government School in Adyar Ward 173.",
                "num_features": 8,
                "num_samples": 120,
            },
        )
        assert r_exp.status_code == 200, r_exp.text
        exp_data = r_exp.json()
        print("LIME method:", exp_data["explanation_method"])
        print("LIME top features:", exp_data["lime"]["features"][:4])
        assert len(exp_data["lime"]["features"]) > 0

        # 2. Interactive "What Changed?"
        r_wc = client.post(
            "/api/xai/what-changed",
            json={
                "original_text": "The streetlight outside our school in Adyar Ward 173 is damaged.",
                "modified_text": "The streetlight outside our school in Adyar Ward 173 is damaged and a live electrical wire is sparking near the entrance.",
                "location": "Adyar Ward 173",
                "submission_date": "2026-10-15",
            },
        )
        assert r_wc.status_code == 200, r_wc.text
        wc = r_wc.json()
        print(
            "What Changed:",
            wc["urgency_comparison"]["original"],
            wc["urgency_comparison"]["original_risk_score"],
            "->",
            wc["urgency_comparison"]["modified"],
            wc["urgency_comparison"]["modified_risk_score"],
        )
        print("Summary:", wc["summary_of_changes"])
        assert wc["urgency_comparison"]["risk_score_delta"] > 0

        # 3. Controlled sensitivity experiments
        r_exps = client.get("/api/xai/experiments")
        assert r_exps.status_code == 200, r_exps.text
        exps = r_exps.json()["experiments"]
        assert len(exps) == 5
        for e in exps:
            print(
                f"EXP [{e['name']}]: dept={e['department_comparison']['original']}->{e['department_comparison']['modified']} | "
                f"urg={e['urgency_comparison']['original']}({e['urgency_comparison']['original_risk_score']})->"
                f"{e['urgency_comparison']['modified']}({e['urgency_comparison']['modified_risk_score']})"
            )

        print("ALL XAI TESTS PASSED!")


if __name__ == "__main__":
    main()
