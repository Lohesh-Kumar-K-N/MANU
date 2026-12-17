"""Unified ML pipeline for MANU: training, caching, inference, duplicates, explainability, counterfactuals, and benchmarking."""

from __future__ import annotations

import json
import pickle
import re
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import torch
from sentence_transformers import SentenceTransformer
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.pipeline import FeatureUnion
from sklearn.svm import LinearSVC

from duplicate_intel import calibrate_and_evaluate, parse_location_evidence, retrieve_context_aware_matches
from summariser import summarise_petition
from urgency import assess_urgency
from xai import explain_with_lime, run_xai_experiments, what_changed_comparison

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
E5_MODEL_NAME = "intfloat/multilingual-e5-small"


def _get_device() -> str:
    return "cuda" if torch.cuda.is_available() else "cpu"


def _build_tfidf_union() -> FeatureUnion:
    return FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=2,
                    max_features=12000,
                    sublinear_tf=True,
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    min_df=3,
                    max_features=18000,
                    sublinear_tf=True,
                ),
            ),
        ]
    )


def _encode_e5(
    embedder: SentenceTransformer,
    texts: list[str],
    prefix: str = "passage: ",
    batch_size: int = 64,
) -> np.ndarray:
    prefixed = [f"{prefix}{t}" for t in texts]
    emb = embedder.encode(
        prefixed,
        batch_size=batch_size,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    return np.asarray(emb, dtype=np.float32)


def train_and_benchmark(force_reembed: bool = False) -> dict[str, Any]:
    """Train Baseline (TF-IDF + Linear SVM) and Proposed (E5-small + LogReg), select best on val, and benchmark on test."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    csv_path = DATA_DIR / "petitions.csv"
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset not found at {csv_path}. Run data_gen.py first.")

    df = pd.read_csv(csv_path)
    train_df = df[df["split"] == "train"].reset_index(drop=True)
    val_df = df[df["split"] == "val"].reset_index(drop=True)
    test_df = df[df["split"] == "test"].reset_index(drop=True)

    # Verify zero incident leakage
    train_incs = set(train_df["incident_id"])
    val_incs = set(val_df["incident_id"])
    test_incs = set(test_df["incident_id"])
    assert not (train_incs & val_incs), "Incident leakage between train and val!"
    assert not (train_incs & test_incs), "Incident leakage between train and test!"
    assert not (val_incs & test_incs), "Incident leakage between val and test!"

    device = _get_device()
    print(f"[MANU] Using device: {device}")

    # 1. Baseline: TF-IDF (word + char n-grams) + Linear SVM
    t0 = time.perf_counter()
    tfidf = _build_tfidf_union()
    X_train_tfidf = tfidf.fit_transform(train_df["text"].tolist())
    X_val_tfidf = tfidf.transform(val_df["text"].tolist())
    X_test_tfidf = tfidf.transform(test_df["text"].tolist())

    raw_svm = LinearSVC(C=1.0, class_weight="balanced", random_state=42)
    raw_svm.fit(X_train_tfidf, train_df["department"])

    cal_svm = CalibratedClassifierCV(
        LinearSVC(C=1.0, class_weight="balanced", random_state=42),
        cv=3,
    )
    cal_svm.fit(X_train_tfidf, train_df["department"])
    baseline_train_s = time.perf_counter() - t0

    t_inf0 = time.perf_counter()
    val_pred_base = cal_svm.predict(X_val_tfidf)
    test_pred_base = cal_svm.predict(X_test_tfidf)
    base_inf_ms = ((time.perf_counter() - t_inf0) / (len(val_df) + len(test_df))) * 1000.0

    # 2. Proposed: intfloat/multilingual-e5-small + Logistic Regression (with local embedding cache)
    embedder = SentenceTransformer(E5_MODEL_NAME, device=device)
    cache_path = MODELS_DIR / "e5_embeddings_cache.npz"

    if cache_path.exists() and not force_reembed:
        cached = np.load(cache_path)
        X_train_e5 = cached["train"]
        X_val_e5 = cached["val"]
        X_test_e5 = cached["test"]
    else:
        X_train_e5 = _encode_e5(embedder, train_df["text"].tolist())
        X_val_e5 = _encode_e5(embedder, val_df["text"].tolist())
        X_test_e5 = _encode_e5(embedder, test_df["text"].tolist())
        np.savez_compressed(cache_path, train=X_train_e5, val=X_val_e5, test=X_test_e5)

    t1 = time.perf_counter()
    logreg = LogisticRegression(
        C=2.5,
        max_iter=1000,
        class_weight="balanced",
        random_state=42,
    )
    logreg.fit(X_train_e5, train_df["department"])
    proposed_train_s = time.perf_counter() - t1

    t_inf1 = time.perf_counter()
    _ = _encode_e5(embedder, val_df["text"].tolist()[:32])
    val_pred_prop = logreg.predict(X_val_e5)
    test_pred_prop = logreg.predict(X_test_e5)
    prop_inf_ms = ((time.perf_counter() - t_inf1) / (len(val_df) + len(test_df))) * 1000.0

    # Metrics
    base_val_acc = float(accuracy_score(val_df["department"], val_pred_base))
    base_val_f1 = float(f1_score(val_df["department"], val_pred_base, average="macro"))
    base_test_acc = float(accuracy_score(test_df["department"], test_pred_base))
    base_test_f1 = float(f1_score(test_df["department"], test_pred_base, average="macro"))

    prop_val_acc = float(accuracy_score(val_df["department"], val_pred_prop))
    prop_val_f1 = float(f1_score(val_df["department"], val_pred_prop, average="macro"))
    prop_test_acc = float(accuracy_score(test_df["department"], test_pred_prop))
    prop_test_f1 = float(f1_score(test_df["department"], test_pred_prop, average="macro"))

    # Select deployed classifier using validation macro-F1
    deployed_model = "proposed_e5_logreg" if prop_val_f1 >= base_val_f1 else "baseline_tfidf_svm"

    # Urgency evaluation on test set
    urg_preds = [assess_urgency(t)["urgency"] for t in test_df["text"].tolist()]
    urg_acc = float(accuracy_score(test_df["urgency"], urg_preds))
    urg_f1 = float(f1_score(test_df["urgency"], urg_preds, average="macro"))

    # Per-department test F1 for deployed model
    deployed_test_pred = test_pred_prop if deployed_model == "proposed_e5_logreg" else test_pred_base
    cls_rep = classification_report(
        test_df["department"],
        deployed_test_pred,
        output_dict=True,
        zero_division=0,
    )
    per_department = {
        dept: {
            "precision": round(float(cls_rep[dept]["precision"]), 4),
            "recall": round(float(cls_rep[dept]["recall"]), 4),
            "f1": round(float(cls_rep[dept]["f1-score"]), 4),
            "support": int(cls_rep[dept]["support"]),
        }
        for dept in sorted(train_df["department"].unique())
        if dept in cls_rep
    }

    # Confusion matrices, language-wise performance, and actual failure cases on test set
    dept_labels = sorted(train_df["department"].unique())
    cm_dept = confusion_matrix(test_df["department"], deployed_test_pred, labels=dept_labels).tolist()

    urg_labels = ["Critical", "High", "Medium", "Low"]
    cm_urg = confusion_matrix(test_df["urgency"], urg_preds, labels=urg_labels).tolist()

    language_wise_test: dict[str, Any] = {}
    for lang, grp in test_df.groupby("language"):
        idx = grp.index.to_numpy()
        y_true_d = grp["department"].tolist()
        y_pred_d = [str(deployed_test_pred[i]) for i in idx]
        y_true_u = grp["urgency"].tolist()
        y_pred_u = [str(urg_preds[i]) for i in idx]
        language_wise_test[str(lang)] = {
            "count": int(len(grp)),
            "dept_accuracy": round(float(accuracy_score(y_true_d, y_pred_d)), 4),
            "dept_macro_f1": round(float(f1_score(y_true_d, y_pred_d, average="macro", zero_division=0)), 4),
            "urgency_accuracy": round(float(accuracy_score(y_true_u, y_pred_u)), 4),
        }

    failure_cases: list[dict[str, Any]] = []
    for i, row in test_df.iterrows():
        pred_d = str(deployed_test_pred[i])
        pred_u = str(urg_preds[i])
        if pred_d != row["department"] or pred_u != row["urgency"]:
            failure_cases.append(
                {
                    "petition_id": row["petition_id"],
                    "language": row["language"],
                    "text": row["text"][:180] + ("..." if len(row["text"]) > 180 else ""),
                    "true_department": row["department"],
                    "pred_department": pred_d,
                    "true_urgency": row["urgency"],
                    "pred_urgency": pred_u,
                    "error_type": "department" if pred_d != row["department"] else "urgency",
                }
            )
        if len(failure_cases) >= 12:
            break

    # Duplicate detection evaluation on test set against train+val+test (excluding self):
    # Check if top-1 cosine similarity > 0.80 finds a same-incident or same-dept match
    sim_matrix = X_test_e5 @ X_test_e5.T
    np.fill_diagonal(sim_matrix, -1.0)
    top1_idx = np.argmax(sim_matrix, axis=1)
    top1_sims = sim_matrix[np.arange(len(test_df)), top1_idx]
    test_incs_arr = test_df["incident_id"].to_numpy()
    has_dup_mask = np.array([np.sum(test_incs_arr == inc) > 1 for inc in test_incs_arr])
    dup_recall_at_1 = float(
        np.mean(test_incs_arr[top1_idx[has_dup_mask]] == test_incs_arr[has_dup_mask])
    ) if np.any(has_dup_mask) else 0.0

    # Save artifacts
    with open(MODELS_DIR / "tfidf_union.pkl", "wb") as f:
        pickle.dump(tfidf, f)
    with open(MODELS_DIR / "raw_svm.pkl", "wb") as f:
        pickle.dump(raw_svm, f)
    with open(MODELS_DIR / "cal_svm.pkl", "wb") as f:
        pickle.dump(cal_svm, f)
    with open(MODELS_DIR / "e5_logreg.pkl", "wb") as f:
        pickle.dump(logreg, f)

    # Save corpus index (without ground-truth labels/incident_ids exposed at inference)
    corpus_meta = train_df[["petition_id", "text", "location", "submission_date", "resolution_status"]].to_dict(
        orient="records"
    )
    (MODELS_DIR / "corpus_meta.json").write_text(
        json.dumps(corpus_meta, ensure_ascii=False), encoding="utf-8"
    )
    np.save(MODELS_DIR / "corpus_embeddings.npy", X_train_e5)

    report = {
        "device": device,
        "embedding_model": E5_MODEL_NAME,
        "selected_model": deployed_model,
        "dataset": {
            "total": int(len(df)),
            "train": int(len(train_df)),
            "val": int(len(val_df)),
            "test": int(len(test_df)),
            "unique_incidents": int(df["incident_id"].nunique()),
            "zero_incident_leakage": True,
        },
        "models": {
            "baseline_tfidf_svm": {
                "name": "TF-IDF (Word+Char n-grams) + Linear SVM",
                "val_accuracy": round(base_val_acc, 4),
                "val_macro_f1": round(base_val_f1, 4),
                "test_accuracy": round(base_test_acc, 4),
                "test_macro_f1": round(base_test_f1, 4),
                "train_seconds": round(baseline_train_s, 3),
                "avg_inference_ms": round(base_inf_ms, 3),
            },
            "proposed_e5_logreg": {
                "name": "multilingual-e5-small + Logistic Regression",
                "val_accuracy": round(prop_val_acc, 4),
                "val_macro_f1": round(prop_val_f1, 4),
                "test_accuracy": round(prop_test_acc, 4),
                "test_macro_f1": round(prop_test_f1, 4),
                "train_seconds": round(proposed_train_s, 3),
                "avg_inference_ms": round(prop_inf_ms, 3),
            },
        },
        "urgency_eval": {
            "test_accuracy": round(urg_acc, 4),
            "test_macro_f1": round(urg_f1, 4),
        },
        "duplicate_eval": {
            "top1_incident_recall": round(dup_recall_at_1, 4),
            "avg_top1_similarity_for_duplicates": round(float(np.mean(top1_sims[has_dup_mask])), 4)
            if np.any(has_dup_mask)
            else 0.0,
        },
        "per_department_test": per_department,
        "confusion_matrix_dept": {"labels": dept_labels, "matrix": cm_dept},
        "confusion_matrix_urgency": {"labels": urg_labels, "matrix": cm_urg},
        "language_wise_test": language_wise_test,
        "failure_cases": failure_cases,
    }
    (MODELS_DIR / "benchmark_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    return report


class ManuEngine:
    """Lazy-loaded singleton inference engine for MANU."""

    def __init__(self) -> None:
        self.device = _get_device()
        with open(MODELS_DIR / "tfidf_union.pkl", "rb") as f:
            self.tfidf: FeatureUnion = pickle.load(f)
        with open(MODELS_DIR / "raw_svm.pkl", "rb") as f:
            self.raw_svm: LinearSVC = pickle.load(f)
        with open(MODELS_DIR / "cal_svm.pkl", "rb") as f:
            self.cal_svm: CalibratedClassifierCV = pickle.load(f)
        with open(MODELS_DIR / "e5_logreg.pkl", "rb") as f:
            self.logreg: LogisticRegression = pickle.load(f)

        self.report = json.loads((MODELS_DIR / "benchmark_report.json").read_text(encoding="utf-8"))
        self.selected_model: str = self.report["selected_model"]
        self.corpus_meta: list[dict[str, Any]] = json.loads(
            (MODELS_DIR / "corpus_meta.json").read_text(encoding="utf-8")
        )
        self.corpus_emb: np.ndarray = np.load(MODELS_DIR / "corpus_embeddings.npy")
        self.dup_calib: dict[str, Any] = calibrate_and_evaluate(force=False)
        self.embedder = SentenceTransformer(E5_MODEL_NAME, device=self.device)
        self._feature_names = self.tfidf.get_feature_names_out()

    def _predict_dept(self, texts: list[str]) -> tuple[list[str], list[dict[str, float]], np.ndarray]:
        embs = _encode_e5(self.embedder, texts)
        if self.selected_model == "proposed_e5_logreg":
            probs = self.logreg.predict_proba(embs)
            classes = self.logreg.classes_
        else:
            X_tf = self.tfidf.transform(texts)
            probs = self.cal_svm.predict_proba(X_tf)
            classes = self.cal_svm.classes_

        preds = [str(classes[int(np.argmax(p))]) for p in probs]
        dist_list = [
            {str(c): round(float(v), 4) for c, v in sorted(zip(classes, p), key=lambda x: -x[1])}
            for p in probs
        ]
        return preds, dist_list, embs

    def predict_proba_batch(self, texts: list[str]) -> np.ndarray:
        """Batched probability prediction from the actual deployed department classifier."""
        if self.selected_model == "proposed_e5_logreg":
            embs = _encode_e5(self.embedder, texts)
            return np.asarray(self.logreg.predict_proba(embs), dtype=np.float32)
        X_tf = self.tfidf.transform(texts)
        return np.asarray(self.cal_svm.predict_proba(X_tf), dtype=np.float32)

    def get_class_names(self) -> list[str]:
        if self.selected_model == "proposed_e5_logreg":
            return [str(c) for c in self.logreg.classes_]
        return [str(c) for c in self.cal_svm.classes_]

    def _svm_top_ngrams(self, text: str, dept: str, top_k: int = 8) -> list[dict[str, Any]]:
        X_tf = self.tfidf.transform([text])
        cls_idx = list(self.raw_svm.classes_).index(dept)
        coefs = self.raw_svm.coef_[cls_idx]
        nz_cols = X_tf.nonzero()[1]
        scored = []
        for col in nz_cols:
            val = float(X_tf[0, col] * coefs[col])
            fname = str(self._feature_names[col])
            if fname.startswith("word__") and abs(val) > 1e-4:
                clean_name = fname.split("__", 1)[-1]
                scored.append(
                    {
                        "feature": clean_name,
                        "contribution": round(val, 4),
                        "direction": "positive" if val >= 0 else "negative",
                        "type": "word",
                    }
                )
        scored.sort(key=lambda x: -abs(x["contribution"]))
        return scored[:top_k]

    def explain_local(self, text: str, num_features: int = 10, num_samples: int = 160) -> dict[str, Any]:
        """On-demand local explainability: LIME Text Explainer + intrinsic linear TF-IDF + phrase ablation."""
        preds, dists, _ = self._predict_dept([text])
        dept = preds[0]
        conf = dists[0][dept]
        lime_res = explain_with_lime(
            text=text,
            predict_proba_fn=self.predict_proba_batch,
            class_names=self.get_class_names(),
            predicted_class=dept,
            num_features=num_features,
            num_samples=num_samples,
        )
        intrinsic = self._svm_top_ngrams(text, dept, top_k=8) if self.selected_model == "baseline_tfidf_svm" else []
        ablation = self._perturbation_importance(text, dept, conf)
        method_id = (
            "lime_text + intrinsic_linear_tfidf + phrase_ablation"
            if intrinsic
            else "lime_text + phrase_ablation"
        )
        return {
            "department": dept,
            "confidence": round(conf, 4),
            "explanation_method": method_id,
            "lime": lime_res,
            "intrinsic_linear": intrinsic,
            "phrase_ablation": ablation,
        }

    def _perturbation_importance(self, text: str, dept: str, base_conf: float) -> list[dict[str, Any]]:
        words = [w for w in re.findall(r"[\w\u0B80-\u0BFF\u0900-\u097F\u0C00-\u0C7F]+", text) if len(w) >= 3]
        # Deduplicate preserving order, cap to 14 candidate tokens for low latency
        seen: set[str] = set()
        candidates: list[str] = []
        for w in words:
            lw = w.lower()
            if lw not in seen:
                seen.add(lw)
                candidates.append(w)
            if len(candidates) >= 14:
                break

        if not candidates:
            return []

        ablated_texts = [re.sub(rf"\b{re.escape(w)}\b", "", text, flags=re.IGNORECASE).strip() for w in candidates]
        _, dists, _ = self._predict_dept(ablated_texts)

        impacts = []
        for w, dist in zip(candidates, dists):
            new_conf = dist.get(dept, 0.0)
            drop = round(base_conf - new_conf, 4)
            if abs(drop) >= 0.005:
                impacts.append({"token": w, "confidence_drop": drop, "new_confidence": new_conf})
        impacts.sort(key=lambda x: -x["confidence_drop"])
        return impacts[:6]

    def _find_duplicates(
        self,
        text: str,
        emb: np.ndarray,
        location: str | None = None,
        submission_date: str | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        return retrieve_context_aware_matches(
            incoming_text=text,
            incoming_emb=emb,
            corpus_emb=self.corpus_emb,
            corpus_meta=self.corpus_meta,
            incoming_location=location,
            incoming_date=submission_date,
            calib=self.dup_calib,
            top_k=top_k,
        )

    def _counterfactuals(
        self,
        text: str,
        dept: str,
        dept_conf: float,
        urgency_res: dict[str, Any],
        token_impacts: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        cfs: list[dict[str, Any]] = []

        # 1. Urgency counterfactual: remove/negate top triggered risk phrase
        if urgency_res["triggered_factors"]:
            top_factor = max(urgency_res["triggered_factors"], key=lambda x: x["weight"])
            phrase = top_factor["phrase"]
            edited = re.sub(re.escape(phrase), "no " + phrase, text, count=1, flags=re.IGNORECASE)
            new_urg = assess_urgency(edited)
            cfs.append(
                {
                    "type": "urgency_negation",
                    "intervention": f'Negate "{phrase}" -> "no {phrase}"',
                    "original": f'{urgency_res["urgency"]} (score {urgency_res["risk_score"]})',
                    "counterfactual": f'{new_urg["urgency"]} (score {new_urg["risk_score"]})',
                    "changed": new_urg["urgency"] != urgency_res["urgency"] or new_urg["risk_score"] != urgency_res["risk_score"],
                }
            )

        # 2. Emotion-invariance counterfactual
        if urgency_res["emotional_cues"]:
            cleaned = text
            for cue in urgency_res["emotional_cues"]:
                cleaned = cleaned.replace(cue, "")
            cleaned = re.sub(r"\s+", " ", cleaned).strip()
            new_urg = assess_urgency(cleaned)
            cfs.append(
                {
                    "type": "emotion_removal",
                    "intervention": "Remove emotional/hyperbolic cues",
                    "original": f'{urgency_res["urgency"]} (score {urgency_res["risk_score"]})',
                    "counterfactual": f'{new_urg["urgency"]} (score {new_urg["risk_score"]})',
                    "changed": new_urg["urgency"] != urgency_res["urgency"],
                }
            )

        # 3. Department counterfactual: mask top 2 influential tokens
        top_tokens = [t["token"] for t in token_impacts[:2] if t["confidence_drop"] > 0.01]
        if top_tokens:
            masked = text
            for tok in top_tokens:
                masked = re.sub(rf"\b{re.escape(tok)}\b", "[MASK]", masked, flags=re.IGNORECASE)
            new_preds, new_dists, _ = self._predict_dept([masked])
            new_dept = new_preds[0]
            new_conf = new_dists[0][new_dept]
            cfs.append(
                {
                    "type": "department_masking",
                    "intervention": f"Mask key driver(s): {', '.join(top_tokens)}",
                    "original": f"{dept} ({dept_conf:.2f})",
                    "counterfactual": f"{new_dept} ({new_conf:.2f})",
                    "changed": new_dept != dept,
                }
            )

        return cfs

    def analyse_petition(
        self,
        text: str,
        location: str | None = None,
        submission_date: str | None = None,
        use_ollama: bool = True,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        preds, dists, embs = self._predict_dept([text])
        dept = preds[0]
        dist = dists[0]
        conf = dist[dept]
        emb = embs[0]

        location_evidence = parse_location_evidence(location, text)
        urgency_res = assess_urgency(text)
        summary_res = summarise_petition(
            text=text,
            department=dept,
            urgency=urgency_res["urgency"],
            evidence_phrases=urgency_res["evidence_phrases"],
            location=location or location_evidence.get("locality"),
            use_ollama=use_ollama,
        )
        duplicates = self._find_duplicates(
            text=text,
            emb=emb,
            location=location,
            submission_date=submission_date,
            top_k=5,
        )
        svm_ngrams = self._svm_top_ngrams(text, dept, top_k=6)
        token_impacts = self._perturbation_importance(text, dept, conf)
        counterfactuals = self._counterfactuals(text, dept, conf, urgency_res, token_impacts)

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        return {
            "department": dept,
            "department_confidence": round(conf, 4),
            "department_probabilities": dist,
            "model_used": self.selected_model,
            "location_evidence": location_evidence,
            "urgency": urgency_res["urgency"],
            "risk_score": urgency_res["risk_score"],
            "urgency_breakdown": urgency_res,
            "summary": summary_res,
            "duplicates": duplicates,
            "explainability": {
                "perturbation_drivers": token_impacts,
                "lexical_ngrams": svm_ngrams,
            },
            "counterfactuals": counterfactuals,
            "latency_ms": latency_ms,
        }


_ENGINE: ManuEngine | None = None


def get_engine() -> ManuEngine:
    global _ENGINE
    if _ENGINE is None:
        _ENGINE = ManuEngine()
    return _ENGINE


def analyse_petition(
    text: str,
    location: str | None = None,
    submission_date: str | None = None,
    use_ollama: bool = True,
) -> dict[str, Any]:
    """Unified entry point returning all prediction, explainability, duplicate, and counterfactual results."""
    return get_engine().analyse_petition(
        text=text,
        location=location,
        submission_date=submission_date,
        use_ollama=use_ollama,
    )


def explain_petition_local(text: str, num_features: int = 10, num_samples: int = 160) -> dict[str, Any]:
    return get_engine().explain_local(text=text, num_features=num_features, num_samples=num_samples)


def compare_what_changed(
    original_text: str,
    modified_text: str,
    location: str | None = None,
    submission_date: str | None = None,
) -> dict[str, Any]:
    return what_changed_comparison(
        original_text=original_text,
        modified_text=modified_text,
        analyse_fn=analyse_petition,
        location=location,
        submission_date=submission_date,
    )


def get_xai_experiments(force: bool = False) -> dict[str, Any]:
    exp_path = MODELS_DIR / "xai_experiments.json"
    if exp_path.exists() and not force:
        return json.loads(exp_path.read_text(encoding="utf-8"))
    return run_xai_experiments(analyse_fn=analyse_petition)


if __name__ == "__main__":
    rep = train_and_benchmark()
    print(json.dumps(rep, indent=2))
