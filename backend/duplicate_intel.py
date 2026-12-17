"""Context-aware multilingual duplicate detection & recurring grievance intelligence for MANU."""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_fscore_support

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"

LOCALITY_TO_DISTRICT: dict[str, str] = {
    "adyar": "Chennai",
    "t. nagar": "Chennai",
    "velachery": "Chennai",
    "anna nagar": "Chennai",
    "tambaram": "Chengalpattu",
    "mylapore": "Chennai",
    "guindy": "Chennai",
    "chromepet": "Chengalpattu",
    "royapuram": "Chennai",
    "kodambakkam": "Chennai",
    "porur": "Chennai",
    "perambur": "Chennai",
    "sholinganallur": "Chennai",
    "ambattur": "Chennai",
    "madipakkam": "Chennai",
    "thiruvanmiyur": "Chennai",
}

KNOWN_LOCALITIES = sorted(LOCALITY_TO_DISTRICT.keys(), key=len, reverse=True)
WARD_PATTERN = re.compile(r"\bward\s*(\d+)\b", re.IGNORECASE)


def parse_location_evidence(location: str | None, text: str = "") -> dict[str, Any]:
    """Extract district, locality, and ward from explicit location metadata and/or petition text."""
    sources: list[str] = []
    if location and location.strip():
        sources.append(location.strip())
    if text:
        sources.append(text)

    combined = " | ".join(sources)
    combined_low = combined.lower()

    locality: str | None = None
    for loc in KNOWN_LOCALITIES:
        if loc in combined_low:
            locality = loc.title()
            break

    ward_m = WARD_PATTERN.search(combined)
    ward = f"Ward {ward_m.group(1)}" if ward_m else None
    district = LOCALITY_TO_DISTRICT.get(locality.lower(), None) if locality else None

    # Fallback: if explicit location was provided but not in known table, use its first token(s)
    if not locality and location and location.strip():
        locality = re.sub(WARD_PATTERN, "", location).strip(" ,-") or None

    has_evidence = bool(locality or ward)
    evidence_source = (
        "metadata+text"
        if (location and location.strip() and any(loc in text.lower() for loc in KNOWN_LOCALITIES))
        else ("metadata" if (location and location.strip()) else ("text" if has_evidence else "none"))
    )

    return {
        "district": district,
        "locality": locality,
        "ward": ward,
        "has_evidence": has_evidence,
        "evidence_source": evidence_source,
    }


def compare_locations(loc_a: dict[str, Any], loc_b: dict[str, Any]) -> dict[str, Any]:
    """Determine location agreement, conflict, or insufficient evidence."""
    if not loc_a["has_evidence"] or not loc_b["has_evidence"]:
        return {
            "status": "insufficient_evidence",
            "agreement_score": 0.0,
            "conflict": False,
            "detail": "Missing location/ward evidence in incoming or historical petition.",
        }

    if loc_a["ward"] and loc_b["ward"]:
        if loc_a["ward"].lower() == loc_b["ward"].lower():
            return {
                "status": "exact_match",
                "agreement_score": 1.0,
                "conflict": False,
                "detail": f"Exact ward & locality match ({loc_b['locality'] or ''} {loc_b['ward']}).".strip(),
            }

    if loc_a["locality"] and loc_b["locality"]:
        if loc_a["locality"].lower() == loc_b["locality"].lower():
            return {
                "status": "locality_match",
                "agreement_score": 0.85,
                "conflict": False,
                "detail": f"Same locality ({loc_b['locality']}).",
            }
        return {
            "status": "conflict",
            "agreement_score": -1.0,
            "conflict": True,
            "detail": f"Location conflict: incoming '{loc_a['locality']}' vs historical '{loc_b['locality']}'.",
        }

    return {
        "status": "insufficient_evidence",
        "agreement_score": 0.0,
        "conflict": False,
        "detail": "Partial location evidence cannot confirm or rule out match.",
    }


def compare_time(date_a: str | None, date_b: str | None) -> dict[str, Any]:
    """Compute temporal relationship between two submission dates."""
    if not date_a or not date_b:
        return {"relation": "unknown", "days_apart": None, "closeness": 0.0}
    try:
        da = date.fromisoformat(date_a[:10])
        db = date.fromisoformat(date_b[:10])
        days = abs((da - db).days)
    except ValueError:
        return {"relation": "unknown", "days_apart": None, "closeness": 0.0}

    if days == 0:
        rel, close = "same_day", 1.0
    elif days <= 3:
        rel, close = "within_3_days", 0.85
    elif days <= 14:
        rel, close = "within_14_days", 0.45
    else:
        rel, close = "older_than_14_days", 0.10

    return {"relation": rel, "days_apart": days, "closeness": close}


def _build_labelled_pairs(
    df: pd.DataFrame,
    embs: np.ndarray,
    split_name: str,
    top_k: int = 5,
) -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]]]:
    """Build labelled candidate pairs from top-k semantic retrieval on a split (no cross-split leakage)."""
    mask = (df["split"] == split_name).to_numpy()
    split_indices = np.where(mask)[0]
    split_embs = embs[split_indices]

    sims = split_embs @ split_embs.T
    np.fill_diagonal(sims, -1.0)

    X_rows: list[list[float]] = []
    y_rows: list[int] = []
    meta_rows: list[dict[str, Any]] = []

    for local_i, global_i in enumerate(split_indices):
        row_a = df.iloc[global_i]
        loc_a = parse_location_evidence(str(row_a.get("location", "")), str(row_a["text"]))
        top_local = np.argsort(-sims[local_i])[:top_k]
        for local_j in top_local:
            global_j = split_indices[int(local_j)]
            row_b = df.iloc[global_j]
            sim = float(sims[local_i, local_j])
            loc_b = parse_location_evidence(str(row_b.get("location", "")), str(row_b["text"]))
            loc_cmp = compare_locations(loc_a, loc_b)
            time_cmp = compare_time(str(row_a["submission_date"]), str(row_b["submission_date"]))

            is_same_incident = int(row_a["incident_id"] == row_b["incident_id"])
            X_rows.append(
                [
                    sim,
                    1.0 if loc_cmp["status"] in ("exact_match", "locality_match") else 0.0,
                    1.0 if loc_cmp["conflict"] else 0.0,
                    float(time_cmp["closeness"]),
                ]
            )
            y_rows.append(is_same_incident)
            meta_rows.append(
                {
                    "sim": sim,
                    "loc_status": loc_cmp["status"],
                    "days_apart": time_cmp["days_apart"],
                    "y": is_same_incident,
                }
            )

    return np.asarray(X_rows, dtype=np.float32), np.asarray(y_rows, dtype=np.int32), meta_rows


def calibrate_and_evaluate(force: bool = False) -> dict[str, Any]:
    """Calibrate semantic-only vs context-aware duplicate thresholds on val pairs and evaluate on test pairs."""
    out_path = MODELS_DIR / "duplicate_eval_report.json"
    if out_path.exists() and not force:
        return json.loads(out_path.read_text(encoding="utf-8"))

    df = pd.read_csv(DATA_DIR / "petitions.csv")
    cached = np.load(MODELS_DIR / "e5_embeddings_cache.npz")

    # Reconstruct full embedding matrix aligned with df index
    embs = np.zeros((len(df), cached["train"].shape[1]), dtype=np.float32)
    embs[df["split"] == "train"] = cached["train"]
    embs[df["split"] == "val"] = cached["val"]
    embs[df["split"] == "test"] = cached["test"]

    X_val, y_val, _ = _build_labelled_pairs(df, embs, "val", top_k=5)
    X_test, y_test, _ = _build_labelled_pairs(df, embs, "test", top_k=5)

    # 1. Semantic similarity alone: sweep threshold on val
    best_sem_thr = 0.85
    best_sem_f1 = -1.0
    for thr in np.linspace(0.70, 0.96, 27):
        preds = (X_val[:, 0] >= thr).astype(int)
        _, _, f1, _ = precision_recall_fscore_support(y_val, preds, average="binary", zero_division=0)
        if f1 > best_sem_f1:
            best_sem_f1 = float(f1)
            best_sem_thr = float(round(thr, 3))

    sem_val_preds = (X_val[:, 0] >= best_sem_thr).astype(int)
    sem_test_preds = (X_test[:, 0] >= best_sem_thr).astype(int)
    sem_vp, sem_vr, sem_vf1, _ = precision_recall_fscore_support(y_val, sem_val_preds, average="binary", zero_division=0)
    sem_tp, sem_tr, sem_tf1, _ = precision_recall_fscore_support(y_test, sem_test_preds, average="binary", zero_division=0)

    # 2. Context-aware retrieval: fit LogisticRegression on validation pairs [sim, loc_match, loc_conflict, time_closeness]
    ctx_clf = LogisticRegression(class_weight="balanced", random_state=42)
    ctx_clf.fit(X_val, y_val)
    ctx_val_probs = ctx_clf.predict_proba(X_val)[:, 1]
    ctx_test_probs = ctx_clf.predict_proba(X_test)[:, 1]

    best_ctx_thr = 0.50
    best_ctx_f1 = -1.0
    for thr in np.linspace(0.30, 0.85, 23):
        preds = (ctx_val_probs >= thr).astype(int)
        _, _, f1, _ = precision_recall_fscore_support(y_val, preds, average="binary", zero_division=0)
        if f1 > best_ctx_f1:
            best_ctx_f1 = float(f1)
            best_ctx_thr = float(round(thr, 3))

    ctx_val_preds = (ctx_val_probs >= best_ctx_thr).astype(int)
    ctx_test_preds = (ctx_test_probs >= best_ctx_thr).astype(int)
    ctx_vp, ctx_vr, ctx_vf1, _ = precision_recall_fscore_support(y_val, ctx_val_preds, average="binary", zero_division=0)
    ctx_tp, ctx_tr, ctx_tf1, _ = precision_recall_fscore_support(y_test, ctx_test_preds, average="binary", zero_division=0)

    report = {
        "pair_counts": {
            "val_pairs": int(len(y_val)),
            "val_positives": int(np.sum(y_val)),
            "test_pairs": int(len(y_test)),
            "test_positives": int(np.sum(y_test)),
        },
        "calibrated_thresholds": {
            "semantic_only_threshold": best_sem_thr,
            "context_prob_threshold": best_ctx_thr,
            "context_weights": {
                "semantic_similarity": round(float(ctx_clf.coef_[0][0]), 4),
                "location_match": round(float(ctx_clf.coef_[0][1]), 4),
                "location_conflict": round(float(ctx_clf.coef_[0][2]), 4),
                "temporal_closeness": round(float(ctx_clf.coef_[0][3]), 4),
                "intercept": round(float(ctx_clf.intercept_[0]), 4),
            },
        },
        "semantic_only": {
            "val_precision": round(float(sem_vp), 4),
            "val_recall": round(float(sem_vr), 4),
            "val_f1": round(float(sem_vf1), 4),
            "test_precision": round(float(sem_tp), 4),
            "test_recall": round(float(sem_tr), 4),
            "test_f1": round(float(sem_tf1), 4),
        },
        "context_aware": {
            "val_precision": round(float(ctx_vp), 4),
            "val_recall": round(float(ctx_vr), 4),
            "val_f1": round(float(ctx_vf1), 4),
            "test_precision": round(float(ctx_tp), 4),
            "test_recall": round(float(ctx_tr), 4),
            "test_f1": round(float(ctx_tf1), 4),
        },
    }
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def _sigmoid(x: float) -> float:
    return float(1.0 / (1.0 + np.exp(-np.clip(x, -20.0, 20.0))))


def retrieve_context_aware_matches(
    incoming_text: str,
    incoming_emb: np.ndarray,
    corpus_emb: np.ndarray,
    corpus_meta: list[dict[str, Any]],
    incoming_location: str | None = None,
    incoming_date: str | None = None,
    calib: dict[str, Any] | None = None,
    top_k: int = 5,
) -> list[dict[str, Any]]:
    """Retrieve top-5 historical petitions and classify each into the 5 grievance intelligence categories."""
    if calib is None:
        calib = calibrate_and_evaluate(force=False)

    sem_thr = float(calib["calibrated_thresholds"]["semantic_only_threshold"])
    ctx_thr = float(calib["calibrated_thresholds"]["context_prob_threshold"])
    weights = calib["calibrated_thresholds"]["context_weights"]

    inc_date = incoming_date or date.today().isoformat()
    loc_a = parse_location_evidence(incoming_location, incoming_text)

    sims = corpus_emb @ incoming_emb
    # Retrieve top 15 by cosine similarity, then re-rank by context-aware score and return top 5
    pool_idx = np.argsort(-sims)[:15]
    candidates: list[dict[str, Any]] = []

    for idx in pool_idx:
        sim = float(sims[int(idx)])
        meta = corpus_meta[int(idx)]
        loc_b = parse_location_evidence(meta.get("location"), meta.get("text", ""))
        loc_cmp = compare_locations(loc_a, loc_b)
        time_cmp = compare_time(inc_date, meta.get("submission_date"))
        prev_status = meta.get("resolution_status", "Open")

        logit = (
            weights["intercept"]
            + weights["semantic_similarity"] * sim
            + weights["location_match"] * (1.0 if loc_cmp["status"] in ("exact_match", "locality_match") else 0.0)
            + weights["location_conflict"] * (1.0 if loc_cmp["conflict"] else 0.0)
            + weights["temporal_closeness"] * float(time_cmp["closeness"])
        )
        ctx_prob = round(_sigmoid(logit), 4)

        # Distinguish the 5 categories without assuming independence without metadata
        if loc_cmp["conflict"]:
            category = "Similar at different locations"
            recommendation = "reject"
            explanation = (
                f"Rejected as duplicate despite {sim:.1%} semantic similarity: {loc_cmp['detail']}"
            )
        elif loc_cmp["status"] == "insufficient_evidence":
            category = "Insufficient evidence"
            recommendation = "review" if sim >= sem_thr else "reject"
            explanation = (
                f"Cannot confirm match ({sim:.1%} similarity): {loc_cmp['detail']}"
            )
        elif sim >= sem_thr and prev_status == "Resolved":
            category = "Recurrence of resolved grievance"
            recommendation = "recommend"
            explanation = (
                f"Likely recurrence of previously Resolved grievance ({sim:.1%} similarity, "
                f"{loc_cmp['detail']} {time_cmp['days_apart']} days after prior submission)."
            )
        elif sim >= 0.90 and ctx_prob >= ctx_thr and (time_cmp["days_apart"] is not None and time_cmp["days_apart"] <= 3):
            category = "Potential duplicate"
            recommendation = "recommend"
            explanation = (
                f"High semantic ({sim:.1%}) and context ({ctx_prob:.1%}) match with {loc_cmp['detail']} "
                f"within {time_cmp['days_apart']} day(s); prior status is {prev_status}."
            )
        elif sim >= (sem_thr - 0.06) and loc_cmp["status"] in ("exact_match", "locality_match") and time_cmp["relation"] != "unknown":
            category = "Multiple independent reports"
            recommendation = "review"
            explanation = (
                f"Distinct phrasing ({sim:.1%} similarity) with corroborating location ({loc_cmp['detail']}) "
                f"and temporal metadata ({time_cmp['relation'].replace('_', ' ')}); suggests independent reports of a common incident."
            )
        else:
            category = "Insufficient evidence"
            recommendation = "reject"
            explanation = (
                f"Semantic similarity ({sim:.1%}) and context score ({ctx_prob:.1%}) are below calibrated thresholds "
                f"(sem >= {sem_thr:.2f}, ctx >= {ctx_thr:.2f})."
            )

        candidates.append(
            {
                "petition_id": meta["petition_id"],
                "original_petition": meta["text"],
                "text_snippet": meta["text"][:160] + ("..." if len(meta["text"]) > 160 else ""),
                "semantic_similarity": round(sim, 4),
                "context_score": ctx_prob,
                "classification": category,
                "recommendation": recommendation,
                "location_relation": loc_cmp["status"],
                "location_detail": loc_cmp["detail"],
                "location": meta.get("location", ""),
                "district": loc_b["district"],
                "ward": loc_b["ward"],
                "temporal_relation": time_cmp["relation"],
                "days_apart": time_cmp["days_apart"],
                "submission_date": meta.get("submission_date", ""),
                "previous_status": prev_status,
                "explanation": explanation,
            }
        )

    candidates.sort(key=lambda x: (-x["context_score"], -x["semantic_similarity"]))
    return candidates[:top_k]


if __name__ == "__main__":
    rep = calibrate_and_evaluate(force=True)
    print(json.dumps(rep, indent=2))
