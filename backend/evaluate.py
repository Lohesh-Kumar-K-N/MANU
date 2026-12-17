"""Reproducible final evaluation script for MANU on held-out test set, challenge set, and counterfactual consistency."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)

sys.path.insert(0, str(Path(__file__).resolve().parent))

from duplicate_intel import calibrate_and_evaluate, retrieve_context_aware_matches
from ml_pipeline import DATA_DIR, MODELS_DIR, ManuEngine, _encode_e5
from urgency import assess_urgency
from xai import what_changed_comparison

CHALLENGE_CASES: list[dict[str, Any]] = [
    # Negations (5)
    {"id": "CH-01", "category": "negation", "lang": "en", "dept": "Electricity", "urgency": "Low", "loc": "Adyar Ward 173",
     "text": "There is no sparking, no fire, and no power outage; just requesting replacement of a rusted padlock on our EB meter box in Adyar Ward 173."},
    {"id": "CH-02", "category": "negation", "lang": "en", "dept": "Water Supply", "urgency": "Low", "loc": "Mylapore Ward 125",
     "text": "No water leak or contamination has occurred. Kindly update the owner name on the water tax card in Mylapore Ward 125."},
    {"id": "CH-03", "category": "negation", "lang": "tanglish", "dept": "Electricity", "urgency": "Low", "loc": "Tambaram East",
     "text": "Tambaram East la current problem ethuvum illa, fire um illa, meter box door lock mattum loose ah iruku."},
    {"id": "CH-04", "category": "negation", "lang": "en", "dept": "Police and Public Safety", "urgency": "Low", "loc": "T. Nagar Ward 136",
     "text": "No crime or emergency occurred; requesting passport police verification status in T. Nagar Ward 136."},
    {"id": "CH-05", "category": "negation", "lang": "en", "dept": "Public Health", "urgency": "Low", "loc": "Velachery Ward 179",
     "text": "There is no disease outbreak; just asking for the date of the next routine child immunization camp in Velachery Ward 179."},
    # Emotionally different descriptions of identical / low-risk vs calm critical (5)
    {"id": "CH-06", "category": "emotion_low", "lang": "en", "dept": "Revenue and Land Records", "urgency": "Low", "loc": "Chromepet Ward 12",
     "text": "URGENT EMERGENCY PLEASE HELP IMMEDIATELY!! This is ruining my life! Fix a minor spelling correction in my father's initial on the income certificate at Chromepet Ward 12!"},
    {"id": "CH-07", "category": "emotion_low", "lang": "tanglish", "dept": "Public Transport", "urgency": "Low", "loc": "Porur Main Road",
     "text": "Romba tension ah iruku!! Please udane paarunga!! Porur Main Road bus stop la timing board mattum vecha nalla irukum, bus ellam regular ah varuthu."},
    {"id": "CH-08", "category": "calm_critical", "lang": "en", "dept": "Electricity", "urgency": "Critical", "loc": "Anna Nagar Ward 101",
     "text": "Respectfully bringing to notice: a live 11kV overhead electric wire snapped and is sparking on the wet road outside Government School in Anna Nagar Ward 101."},
    {"id": "CH-09", "category": "calm_critical", "lang": "en", "dept": "Water Supply", "urgency": "Critical", "loc": "Royapuram Ward 52",
     "text": "For your kind technical intervention: sewage water is mixing into the drinking water pipeline in Royapuram Ward 52 for 3 days and children are vomiting."},
    {"id": "CH-10", "category": "emotion_high", "lang": "en", "dept": "Sanitation", "urgency": "High", "loc": "Kodambakkam Ward 130",
     "text": "Garbage has not been collected in Kodambakkam Ward 130 for 9 days; rotting heaps are blocking the lane and breeding mosquitoes."},
    # Cross-language paraphrases (5)
    {"id": "CH-11", "category": "cross_lingual_ta", "lang": "ta", "dept": "Water Supply", "urgency": "Critical", "loc": "Adyar Ward 173",
     "text": "Adyar Ward 173 பகுதியில் குடிநீர் குழாயில் கழிவுநீர் கலந்து வருகிறது, குழந்தைகள் வாந்தியால் பாதிக்கப்பட்டுள்ளனர்."},
    {"id": "CH-12", "category": "cross_lingual_tanglish", "lang": "tanglish", "dept": "Water Supply", "urgency": "Critical", "loc": "Adyar Ward 173",
     "text": "Adyar Ward 173 la drinking water pipe la sewage mix aaguthu 3 days ah, pasanga vomiting panraanga."},
    {"id": "CH-13", "category": "cross_lingual_ta", "lang": "ta", "dept": "Electricity", "urgency": "Critical", "loc": "Guindy Industrial Estate",
     "text": "Guindy Industrial Estate பள்ளி அருகே உயர்மின்னழுத்த கம்பி அறுந்து தீப்பொறி பறக்கிறது, உயிர் ஆபத்து உள்ளது."},
    {"id": "CH-14", "category": "cross_lingual_hi", "lang": "hi", "dept": "Public Health", "urgency": "Critical", "loc": "Perambur Ward 70",
     "text": "Perambur Ward 70 में 48 घंटे में डेंगू बुखार के 14 मरीज अस्पताल में भर्ती हुए हैं, तुरंत मेडिकल कैंप भेजें।"},
    {"id": "CH-15", "category": "cross_lingual_te", "lang": "te", "dept": "Public Transport", "urgency": "High", "loc": "Tambaram East",
     "text": "Tambaram East మీదుగా వెళ్లే ఉదయం బస్సులు 4 రోజులుగా రద్దు చేయబడ్డాయి, విద్యార్థులు ఇబ్బంది పడుతున్నారు."},
    # Spelling variations / noisy typos (5)
    {"id": "CH-16", "category": "typos", "lang": "en", "dept": "Electricity", "urgency": "Critical", "loc": "Madipakkam Ward 188",
     "text": "Tansformer at Madipakkam Ward 188 caught fire and thick smoke near schol, live wire sparking!"},
    {"id": "CH-17", "category": "typos", "lang": "en", "dept": "Roads and Infrastructure", "urgency": "High", "loc": "Velachery Ward 179",
     "text": "Deep waterloged pothols outside Velachery Ward 179 hospitl gate blocking ambulnce."},
    {"id": "CH-18", "category": "typos", "lang": "en", "dept": "Sanitation", "urgency": "High", "loc": "Ambattur Ward 84",
     "text": "Garbge not collected in Ambattur Ward 84 for 9 days and mosqitos breeding in open dranage."},
    {"id": "CH-19", "category": "typos", "lang": "tanglish", "dept": "Water Supply", "urgency": "High", "loc": "Sholinganallur OMR",
     "text": "Sholinganallur OMR la 6 days ah metro watr eh varala, old age home romba suffer aaguthu."},
    {"id": "CH-20", "category": "typos", "lang": "en", "dept": "Revenue and Land Records", "urgency": "High", "loc": "Chromepet Ward 12",
     "text": "Forged patta transfer with fake document on ancestral land in Chromepet Ward 12, urgent freeze needed."},
    # Ambiguous & Multiple hazards (6)
    {"id": "CH-21", "category": "multi_hazard", "lang": "en", "dept": "Electricity", "urgency": "Critical", "loc": "Thiruvanmiyur Ward 181",
     "text": "Flooded pothole at Thiruvanmiyur Ward 181 has a submerged broken electric wire sparking in stagnant water near pedestrians."},
    {"id": "CH-22", "category": "ambiguous", "lang": "en", "dept": "Roads and Infrastructure", "urgency": "High", "loc": "Porur Main Road",
     "text": "Water pipeline repair crew dug up Porur Main Road 2 weeks ago and left a deep open trench without barricades blocking buses."},
    {"id": "CH-23", "category": "ambiguous", "lang": "en", "dept": "Public Health", "urgency": "High", "loc": "Royapuram Ward 52",
     "text": "Uncollected garbage and open drain behind Royapuram Ward 52 maternity clinic has caused 8 dengue cases this week."},
    {"id": "CH-24", "category": "multi_hazard", "lang": "en", "dept": "Public Transport", "urgency": "Critical", "loc": "Guindy Industrial Estate",
     "text": "Brakes failed on MTC bus near Guindy Industrial Estate signal; bus mounted the divider and passengers are injured inside."},
    {"id": "CH-25", "category": "multi_hazard", "lang": "en", "dept": "Police and Public Safety", "urgency": "Critical", "loc": "Perambur Ward 70",
     "text": "Armed gang fight and stone pelting happening right now near Perambur Ward 70 railway gate; commuters are trapped and injured."},
    {"id": "CH-26", "category": "ambiguous", "lang": "en", "dept": "Revenue and Land Records", "urgency": "Critical", "loc": "Madipakkam Ward 188",
     "text": "Illegal bulldozer demolition of a widow's hut happening right now on disputed land in Madipakkam Ward 188 without court notice."},
    # Location conflicts & routine medium/low (6)
    {"id": "CH-27", "category": "loc_conflict", "lang": "en", "dept": "Roads and Infrastructure", "urgency": "Critical", "loc": "T. Nagar Ward 136",
     "text": "Massive 6-foot sinkhole opened up in the middle of T. Nagar Ward 136 arterial road; two motorcycles fell in this morning."},
    {"id": "CH-28", "category": "loc_conflict", "lang": "en", "dept": "Sanitation", "urgency": "Critical", "loc": "Anna Nagar Ward 101",
     "text": "Overflowing raw sewage and medical waste dumped behind Anna Nagar Ward 101 primary school is flooding the playground."},
    {"id": "CH-29", "category": "medium", "lang": "en", "dept": "Electricity", "urgency": "Medium", "loc": "Kodambakkam Ward 130",
     "text": "Twelve street lights along Kodambakkam Ward 130 main road have been non-functional for 10 days."},
    {"id": "CH-30", "category": "medium", "lang": "en", "dept": "Police and Public Safety", "urgency": "Medium", "loc": "Mylapore Ward 125",
     "text": "Loud DJ music past 11:30 PM at Mylapore Ward 125 marriage hall is disturbing elderly residents and students."},
    {"id": "CH-31", "category": "medium", "lang": "en", "dept": "Public Transport", "urgency": "Medium", "loc": "Velachery Ward 179",
     "text": "Buses frequently skip the Velachery Ward 179 stop between 8 AM and 9:30 AM, forcing commuters to wait over 45 minutes."},
    {"id": "CH-32", "category": "medium", "lang": "en", "dept": "Water Supply", "urgency": "Medium", "loc": "Adyar Ward 173",
     "text": "Low water pressure in Adyar Ward 173 second cross street for the last two weeks; water only reaches ground floor taps."},
]


def _classify_error_cause(true_u: str, pred_u: str, text: str) -> tuple[str, str]:
    low = text.lower()
    if any(ord(c) > 127 for c in text):
        return (
            "Non-English script/phrasing not fully covered by regex urgency rules.",
            "Expand Tamil/Hindi/Telugu/Tanglish risk phrase lexicon or train a calibrated multilingual urgency classifier.",
        )
    if true_u == "Critical" and pred_u == "High":
        return (
            "Biohazard/sewage terms scored below Critical threshold (58) without an explicit immediate_danger trigger.",
            "Adjust acute biohazard/school-flooding combined rule weight or add co-occurrence boost for vulnerable_population + health_hazard.",
        )
    if true_u == "High" and pred_u == "Medium":
        return (
            "Specific domain hazard phrase (e.g., vaccine stockout / broken slab) matched moderate rule or missed high-severity pattern.",
            "Add explicit medical-supply disruption and open-drain hazard patterns to RISK_RULES.",
        )
    return (
        "Boundary score near threshold or implicit urgency context without explicit keyword.",
        "Combine transparent rule scores with calibrated semantic urgency features.",
    )


def run_final_evaluation() -> dict[str, Any]:
    eng = ManuEngine()
    df = pd.read_csv(DATA_DIR / "petitions.csv")
    test_df = df[df["split"] == "test"].reset_index(drop=True)
    test_texts = test_df["text"].tolist()

    # 1. Baseline vs Proposed on untouched held-out test set
    t0 = time.perf_counter()
    X_test_tf = eng.tfidf.transform(test_texts)
    base_preds = eng.cal_svm.predict(X_test_tf)
    base_lat_ms = ((time.perf_counter() - t0) / len(test_texts)) * 1000.0

    t1 = time.perf_counter()
    X_test_e5 = _encode_e5(eng.embedder, test_texts)
    prop_preds = eng.logreg.predict(X_test_e5)
    prop_lat_ms = ((time.perf_counter() - t1) / len(test_texts)) * 1000.0

    def _metrics(y_true, y_pred):
        p, r, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="macro", zero_division=0)
        return {
            "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
            "macro_precision": round(float(p), 4),
            "macro_recall": round(float(r), 4),
            "macro_f1": round(float(f1), 4),
        }

    base_m = _metrics(test_df["department"], base_preds)
    prop_m = _metrics(test_df["department"], prop_preds)
    base_m["avg_latency_ms"] = round(base_lat_ms, 3)
    prop_m["avg_latency_ms"] = round(prop_lat_ms, 3)

    deployed_preds = base_preds if eng.selected_model == "baseline_tfidf_svm" else prop_preds
    dept_labels = sorted(df["department"].unique())
    cm_dept = confusion_matrix(test_df["department"], deployed_preds, labels=dept_labels).tolist()
    per_dept = classification_report(test_df["department"], deployed_preds, output_dict=True, zero_division=0)

    # 2. Urgency + Critical Urgency Recall
    urg_preds = [assess_urgency(t)["urgency"] for t in test_texts]
    urg_m = _metrics(test_df["urgency"], urg_preds)
    urg_labels = ["Critical", "High", "Medium", "Low"]
    cm_urg = confusion_matrix(test_df["urgency"], urg_preds, labels=urg_labels).tolist()
    urg_rep = classification_report(test_df["urgency"], urg_preds, output_dict=True, zero_division=0)
    critical_recall = round(float(urg_rep["Critical"]["recall"]), 4)

    # 3. Duplicate Retrieval: Semantic-only vs Context-aware + Recall@5
    dup_eval = calibrate_and_evaluate(force=False)
    # Compute Recall@5 on test incidents that have >= 2 reports in test
    sim_mat = X_test_e5 @ X_test_e5.T
    np.fill_diagonal(sim_mat, -1.0)
    test_incs = test_df["incident_id"].to_numpy()
    r5_hits, r5_total = 0, 0
    for i in range(len(test_df)):
        if np.sum(test_incs == test_incs[i]) > 1:
            r5_total += 1
            top5 = np.argsort(-sim_mat[i])[:5]
            if any(test_incs[j] == test_incs[i] for j in top5):
                r5_hits += 1
    recall_at_5 = round(r5_hits / max(1, r5_total), 4)

    # 4. Language-wise performance with sample counts
    lang_perf = {}
    for lang, grp in test_df.groupby("language"):
        idx = grp.index.to_numpy()
        y_td = grp["department"].tolist()
        y_pd = [str(deployed_preds[i]) for i in idx]
        y_tu = grp["urgency"].tolist()
        y_pu = [str(urg_preds[i]) for i in idx]
        lang_perf[str(lang)] = {
            "count": int(len(grp)),
            "dept_accuracy": round(float(accuracy_score(y_td, y_pd)), 4),
            "dept_macro_f1": round(float(precision_recall_fscore_support(y_td, y_pd, average="macro", zero_division=0)[2]), 4),
            "urgency_accuracy": round(float(accuracy_score(y_tu, y_pu)), 4),
        }

    # 5. Independent 32-case Challenge Set
    (DATA_DIR / "challenge_set.json").write_text(json.dumps(CHALLENGE_CASES, indent=2, ensure_ascii=False), encoding="utf-8")
    ch_dept_preds, ch_urg_preds, ch_failures = [], [], []
    for c in CHALLENGE_CASES:
        res = eng.analyse_petition(c["text"], location=c["loc"], use_ollama=False)
        ch_dept_preds.append(res["department"])
        ch_urg_preds.append(res["urgency"])
        if res["department"] != c["dept"] or res["urgency"] != c["urgency"]:
            cause, fix = _classify_error_cause(c["urgency"], res["urgency"], c["text"])
            ch_failures.append({
                "id": c["id"],
                "category": c["category"],
                "expected": f"{c['dept']} / {c['urgency']}",
                "predicted": f"{res['department']} / {res['urgency']}",
                "cause": cause,
                "proposed_improvement": fix,
            })

    ch_dept_acc = round(float(accuracy_score([c["dept"] for c in CHALLENGE_CASES], ch_dept_preds)), 4)
    ch_urg_acc = round(float(accuracy_score([c["urgency"] for c in CHALLENGE_CASES], ch_urg_preds)), 4)

    # 6. Counterfactual consistency checks
    # 6a. Irrelevant wording / politeness invariance
    cf_invariance = what_changed_comparison(
        "Kindly requesting a water meter name correction in T. Nagar Ward 136. There is no leak.",
        "URGENT PLEASE HELP IMMEDIATELY!! Fix the water meter name correction in T. Nagar Ward 136 RIGHT NOW!! Note: there is no leak.",
        eng.analyse_petition,
        location="T. Nagar Ward 136",
        submission_date="2026-10-15",
    )
    # 6b. Genuine hazard added -> urgency must increase
    cf_hazard = what_changed_comparison(
        "The streetlight outside our school in Adyar Ward 173 is damaged.",
        "The streetlight outside our school in Adyar Ward 173 is damaged and a live electrical wire is sparking near the entrance.",
        eng.analyse_petition,
        location="Adyar Ward 173",
        submission_date="2026-10-15",
    )
    # 6c. Location change prevents duplicate match
    dups_same_loc = retrieve_context_aware_matches(
        "Sewage water is mixing into drinking water pipe in Adyar Ward 173 for 3 days.",
        _encode_e5(eng.embedder, ["Sewage water is mixing into drinking water pipe in Adyar Ward 173 for 3 days."])[0],
        eng.corpus_emb,
        eng.corpus_meta,
        incoming_location="Adyar Ward 173",
        incoming_date="2026-10-15",
        calib=eng.dup_calib,
        top_k=5,
    )
    dups_diff_loc = retrieve_context_aware_matches(
        "Sewage water is mixing into drinking water pipe in Guindy Industrial Estate for 3 days.",
        _encode_e5(eng.embedder, ["Sewage water is mixing into drinking water pipe in Guindy Industrial Estate for 3 days."])[0],
        eng.corpus_emb,
        eng.corpus_meta,
        incoming_location="Guindy Industrial Estate",
        incoming_date="2026-10-15",
        calib=eng.dup_calib,
        top_k=5,
    )

    cf_consistency = {
        "irrelevant_wording_preserves_predictions": (
            not cf_invariance["department_comparison"]["changed"]
            and not cf_invariance["urgency_comparison"]["changed"]
        ),
        "genuine_hazard_increases_urgency": (
            cf_hazard["urgency_comparison"]["risk_score_delta"] > 0
            and cf_hazard["urgency_comparison"]["modified"] == "Critical"
        ),
        "location_conflict_blocks_duplicate_recommendation": any(
            m["classification"] == "Similar at different locations" and m["recommendation"] == "reject"
            for m in dups_diff_loc
        ),
    }

    # 7. Detailed test-set error analysis
    test_errors = []
    for i, row in test_df.iterrows():
        pd_d, pd_u = str(deployed_preds[i]), str(urg_preds[i])
        if pd_d != row["department"] or pd_u != row["urgency"]:
            cause, fix = _classify_error_cause(row["urgency"], pd_u, row["text"])
            test_errors.append({
                "petition_id": row["petition_id"],
                "language": row["language"],
                "expected": f"{row['department']} / {row['urgency']}",
                "predicted": f"{pd_d} / {pd_u}",
                "text": row["text"][:150],
                "possible_cause": cause,
                "proposed_improvement": fix,
            })
        if len(test_errors) >= 8:
            break

    report = {
        "held_out_test_size": int(len(test_df)),
        "selected_model": eng.selected_model,
        "department_models": {
            "baseline_tfidf_svm": base_m,
            "proposed_e5_logreg": prop_m,
        },
        "per_department_deployed": {k: per_dept[k] for k in dept_labels if k in per_dept},
        "confusion_matrix_dept": {"labels": dept_labels, "matrix": cm_dept},
        "urgency_test": {**urg_m, "critical_urgency_recall": critical_recall},
        "confusion_matrix_urgency": {"labels": urg_labels, "matrix": cm_urg},
        "duplicate_retrieval": {**dup_eval, "recall_at_5": recall_at_5},
        "language_wise_test": lang_perf,
        "challenge_set": {
            "total_cases": len(CHALLENGE_CASES),
            "dept_accuracy": ch_dept_acc,
            "urgency_accuracy": ch_urg_acc,
            "failures": ch_failures,
        },
        "counterfactual_consistency": cf_consistency,
        "test_error_analysis": test_errors,
    }

    (MODELS_DIR / "final_evaluation_report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({
        "test_size": report["held_out_test_size"],
        "baseline_tfidf_svm": base_m,
        "proposed_e5_logreg": prop_m,
        "urgency_test": report["urgency_test"],
        "duplicate_recall_at_5": recall_at_5,
        "dup_sem_vs_ctx_test_f1": [dup_eval["semantic_only"]["test_f1"], dup_eval["context_aware"]["test_f1"]],
        "language_wise_test": lang_perf,
        "challenge_set_summary": {"total": len(CHALLENGE_CASES), "dept_acc": ch_dept_acc, "urg_acc": ch_urg_acc, "failures": len(ch_failures)},
        "counterfactual_consistency": cf_consistency,
    }, indent=2))
    return report


if __name__ == "__main__":
    run_final_evaluation()
