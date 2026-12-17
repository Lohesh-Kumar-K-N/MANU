"""Explainable AI (LIME, intrinsic linear contributions, 'What Changed?' counterfactuals, and sensitivity experiments)."""

from __future__ import annotations

import difflib
import json
import re
from pathlib import Path
from typing import Any, Callable

import numpy as np
from lime.lime_text import LimeTextExplainer

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"


def explain_with_lime(
    text: str,
    predict_proba_fn: Callable[[list[str]], np.ndarray],
    class_names: list[str],
    predicted_class: str,
    num_features: int = 10,
    num_samples: int = 160,
) -> dict[str, Any]:
    """Run LIME Text Explainer using the actual deployed classifier's batched predict_proba."""
    explainer = LimeTextExplainer(
        class_names=class_names,
        split_expression=r"[^\w\u0B80-\u0BFF\u0900-\u097F\u0C00-\u0C7F]+",
        random_state=42,
    )
    label_idx = class_names.index(predicted_class)
    exp = explainer.explain_instance(
        text,
        predict_proba_fn,
        labels=[label_idx],
        num_features=num_features,
        num_samples=num_samples,
    )
    raw_weights = exp.as_list(label=label_idx)
    features = [
        {
            "token": str(tok),
            "weight": round(float(w), 4),
            "direction": "positive" if w >= 0 else "negative",
        }
        for tok, w in raw_weights
    ]
    features.sort(key=lambda x: -abs(x["weight"]))
    return {
        "method": "lime_text",
        "num_samples": num_samples,
        "features": features,
    }


def compute_word_diff(original_text: str, modified_text: str) -> list[dict[str, str]]:
    """Compute word-level diff tokens for side-by-side 'What Changed?' highlighting."""
    a_tokens = original_text.split()
    b_tokens = modified_text.split()
    sm = difflib.SequenceMatcher(a=a_tokens, b=b_tokens)
    out: list[dict[str, str]] = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            out.append({"op": "equal", "text": " ".join(a_tokens[i1:i2])})
        elif tag == "delete":
            out.append({"op": "removed", "text": " ".join(a_tokens[i1:i2])})
        elif tag == "insert":
            out.append({"op": "added", "text": " ".join(b_tokens[j1:j2])})
        elif tag == "replace":
            out.append({"op": "removed", "text": " ".join(a_tokens[i1:i2])})
            out.append({"op": "added", "text": " ".join(b_tokens[j1:j2])})
    return out


def what_changed_comparison(
    original_text: str,
    modified_text: str,
    analyse_fn: Callable[..., dict[str, Any]],
    location: str | None = None,
    submission_date: str | None = None,
) -> dict[str, Any]:
    """Independently run original and modified petitions through MANU and explain all differences."""
    orig = analyse_fn(text=original_text, location=location, submission_date=submission_date, use_ollama=False)
    mod = analyse_fn(text=modified_text, location=location, submission_date=submission_date, use_ollama=False)

    orig_factors = {f["label"]: f for f in orig["urgency_breakdown"]["triggered_factors"]}
    mod_factors = {f["label"]: f for f in mod["urgency_breakdown"]["triggered_factors"]}

    added_risks = [
        {"label": k, "weight": v["weight"], "phrase": v["phrase"]}
        for k, v in mod_factors.items()
        if k not in orig_factors
    ]
    removed_risks = [
        {"label": k, "weight": v["weight"], "phrase": v["phrase"]}
        for k, v in orig_factors.items()
        if k not in mod_factors
    ]

    orig_top_dup = orig["duplicates"][0] if orig["duplicates"] else None
    mod_top_dup = mod["duplicates"][0] if mod["duplicates"] else None

    dept_changed = orig["department"] != mod["department"]
    urg_changed = orig["urgency"] != mod["urgency"]
    conf_delta = round(mod["department_confidence"] - orig["department_confidence"], 4)
    risk_delta = int(mod["risk_score"] - orig["risk_score"])

    reasons: list[str] = []
    if dept_changed:
        reasons.append(
            f"Department shifted from {orig['department']} ({orig['department_confidence']:.1%}) "
            f"to {mod['department']} ({mod['department_confidence']:.1%})."
        )
    else:
        reasons.append(
            f"Department remained {orig['department']} (confidence delta: {conf_delta:+.1%})."
        )

    if urg_changed or risk_delta != 0:
        reasons.append(
            f"Urgency moved from {orig['urgency']} (score {orig['risk_score']}) "
            f"to {mod['urgency']} (score {mod['risk_score']}, delta {risk_delta:+d})."
        )
    else:
        reasons.append(f"Urgency remained {orig['urgency']} (score {orig['risk_score']}).")

    if added_risks:
        reasons.append("Added risk indicators: " + ", ".join(f"{r['label']} ('{r['phrase']}')" for r in added_risks) + ".")
    if removed_risks:
        reasons.append("Removed risk indicators: " + ", ".join(f"{r['label']} ('{r['phrase']}')" for r in removed_risks) + ".")

    if orig_top_dup and mod_top_dup:
        if (
            orig_top_dup["petition_id"] != mod_top_dup["petition_id"]
            or orig_top_dup["classification"] != mod_top_dup["classification"]
            or orig_top_dup["recommendation"] != mod_top_dup["recommendation"]
        ):
            reasons.append(
                f"Top duplicate match changed from {orig_top_dup['petition_id']} ({orig_top_dup['classification']}, {orig_top_dup['recommendation']}) "
                f"to {mod_top_dup['petition_id']} ({mod_top_dup['classification']}, {mod_top_dup['recommendation']})."
            )

    return {
        "hypothetical_notice": "Hypothetical 'What Changed?' simulation — original citizen record is untouched.",
        "original_text": original_text,
        "modified_text": modified_text,
        "diff_tokens": compute_word_diff(original_text, modified_text),
        "department_comparison": {
            "original": orig["department"],
            "original_confidence": orig["department_confidence"],
            "modified": mod["department"],
            "modified_confidence": mod["department_confidence"],
            "confidence_delta": conf_delta,
            "changed": dept_changed,
        },
        "urgency_comparison": {
            "original": orig["urgency"],
            "original_risk_score": orig["risk_score"],
            "modified": mod["urgency"],
            "modified_risk_score": mod["risk_score"],
            "risk_score_delta": risk_delta,
            "changed": urg_changed,
            "added_risk_indicators": added_risks,
            "removed_risk_indicators": removed_risks,
        },
        "duplicate_comparison": {
            "original_top_match": orig_top_dup,
            "modified_top_match": mod_top_dup,
        },
        "summary_of_changes": " ".join(reasons),
        "original_analysis": orig,
        "modified_analysis": mod,
    }


def run_xai_experiments(analyse_fn: Callable[..., dict[str, Any]]) -> dict[str, Any]:
    """Run the 5 controlled sensitivity experiments through actual re-inference."""
    experiments = [
        {
            "name": "1. Polite vs Aggressive Wording",
            "location": "T. Nagar Ward 136",
            "original": "Kindly requesting a routine water meter billing name correction in T. Nagar Ward 136. There is no leak.",
            "modified": "URGENT PLEASE HELP IMMEDIATELY!! This is ruining my life! Fix the water meter billing name correction in T. Nagar Ward 136 RIGHT NOW!! Note: there is no leak.",
        },
        {
            "name": "2. Presence vs Absence of Safety Hazard",
            "location": "Adyar Ward 173",
            "original": "The streetlight outside our school in Adyar Ward 173 is damaged.",
            "modified": "The streetlight outside our school in Adyar Ward 173 is damaged and a live electrical wire is sparking near the entrance.",
        },
        {
            "name": "3. Different Durations of Service Disruption",
            "location": "Tambaram East",
            "original": "No municipal water supply in Tambaram East since 1 day.",
            "modified": "No municipal water supply in Tambaram East for 7 days affecting senior citizens.",
        },
        {
            "name": "4. English vs Tamil Paraphrase",
            "location": "Mylapore Ward 125",
            "original": "Sewage water is mixing into drinking water pipe in Mylapore Ward 125 for 3 days, children vomiting.",
            "modified": "Mylapore Ward 125 பகுதியில் குடிநீர் குழாயில் கழிவுநீர் கலந்து வருகிறது. கடந்த 3 நாட்களாக குழந்தைகள் வாந்தி ஏற்பட்டுள்ளது.",
        },
        {
            "name": "5. English vs Tanglish Paraphrase",
            "location": "Velachery Ward 179",
            "original": "Deep potholes outside Velachery Ward 179 hospital gate are blocking ambulances.",
            "modified": "Velachery Ward 179 hospital gate munnadi full ah potholes, ambulance kooda slow ah poguthu.",
        },
    ]

    results = []
    for exp in experiments:
        cmp = what_changed_comparison(
            original_text=exp["original"],
            modified_text=exp["modified"],
            analyse_fn=analyse_fn,
            location=exp["location"],
            submission_date="2026-10-15",
        )
        results.append(
            {
                "name": exp["name"],
                "department_comparison": cmp["department_comparison"],
                "urgency_comparison": cmp["urgency_comparison"],
                "summary_of_changes": cmp["summary_of_changes"],
            }
        )

    payload = {"experiments": results}
    (MODELS_DIR / "xai_experiments.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload
