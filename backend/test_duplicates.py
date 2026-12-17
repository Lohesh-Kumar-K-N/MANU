"""End-to-end tests for context-aware multilingual duplicate detection & officer decisions."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient

from app import app
from ml_pipeline import get_engine


def main() -> None:
    with TestClient(app) as client:
        _ = get_engine()

        # 1. Cross-lingual retrieval test: English, Tamil, and Tanglish for same incident
        for lang_tag, txt in [
            (
                "EN",
                "Sewage water is mixing into drinking water pipe in Adyar Ward 173 for 3 days, children vomiting.",
            ),
            (
                "TA",
                "Adyar Ward 173 பகுதியில் குடிநீர் குழாயில் கழிவுநீர் கலந்து வருகிறது, குழந்தைகள் பாதிக்கப்பட்டுள்ளனர்.",
            ),
            (
                "Tanglish",
                "Adyar Ward 173 area la drinking water pipe la drainage water mix aaguthu 3 days ah, pasanga sick aaguraanga.",
            ),
        ]:
            res = client.post(
                "/api/analyse",
                json={
                    "text": txt,
                    "location": "Adyar Ward 173",
                    "submission_date": "2026-10-15",
                    "save_to_db": True,
                    "use_ollama": False,
                },
            )
            assert res.status_code == 200, res.text
            d = res.json()
            dups = d["analysis"]["duplicates"]
            assert len(dups) == 5, f"Expected top 5, got {len(dups)}"
            top = dups[0]
            print(
                f"[{lang_tag}] code={d['petition_code']} top1={top['petition_id']} "
                f"sim={top['semantic_similarity']} ctx={top['context_score']} "
                f"cls={top['classification']} loc={top['location_relation']}"
            )

        # 2. Negative test: Same complaint in DIFFERENT location -> 'Similar at different locations'
        neg = client.post(
            "/api/analyse",
            json={
                "text": "Sewage water is mixing into drinking water pipe in Guindy Industrial Estate for 3 days.",
                "location": "Guindy Industrial Estate",
                "submission_date": "2026-10-15",
                "save_to_db": True,
                "use_ollama": False,
            },
        ).json()
        neg_dups = neg["analysis"]["duplicates"]
        print(
            "[DIFF_LOC] top1:",
            neg_dups[0]["classification"],
            "|",
            neg_dups[0]["location_relation"],
            "|",
            neg_dups[0]["recommendation"],
        )
        assert any(m["classification"] == "Similar at different locations" for m in neg_dups), neg_dups

        # 3. Insufficient evidence test: No location provided
        ins = client.post(
            "/api/analyse",
            json={
                "text": "Water pressure is very low for the past two weeks.",
                "location": None,
                "submission_date": None,
                "save_to_db": False,
                "use_ollama": False,
            },
        ).json()
        ins_dups = ins["analysis"]["duplicates"]
        print("[NO_LOC] top1:", ins_dups[0]["classification"], "|", ins_dups[0]["location_relation"])
        assert ins_dups[0]["classification"] == "Insufficient evidence"

        # 4. Officer confirm & reject duplicate decisions (preserving original petitions)
        pcode = neg["petition_code"]
        cand_id = neg_dups[0]["petition_id"]
        dec = client.post(
            f"/api/petitions/{pcode}/duplicate-decision",
            json={
                "candidate_petition_id": cand_id,
                "decision": "rejected",
                "notes": "Confirmed different ward",
            },
        )
        assert dec.status_code == 200 and len(dec.json()["duplicate_decisions"]) == 1

        # 5. Benchmarks endpoint includes duplicate_eval
        b = client.get("/api/benchmarks").json()
        assert "duplicate_eval" in b and "context_aware" in b["duplicate_eval"]
        print("ALL CONTEXT-AWARE DUPLICATE TESTS PASSED!")


if __name__ == "__main__":
    main()
