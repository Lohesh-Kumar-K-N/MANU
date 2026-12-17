# MANU (மனு) — Explainable Multilingual Petition Triage Engine

MANU is an explainable multilingual civic grievance triage platform built with **React + Vite**, **FastAPI**, **Python ML (Scikit-learn, SentenceTransformers, LIME)**, and **SQLite**, with optional local LLM summarisation via **Ollama (`qwen2.5:3b-instruct`)** and a deterministic extractive fallback.

---

## 1. Architecture

```text
manu/
├── backend/
│   ├── data_gen.py          # Seeded (SEED=42) multilingual dataset generator (1,000 petitions, 466 incidents)
│   ├── urgency.py           # Transparent 6-dimension contextual risk scoring + negation & emotion filtering
│   ├── duplicate_intel.py   # Context-aware E5 retrieval (top-5), 5-category classification & val/test calibration
│   ├── summariser.py        # Local Ollama Qwen2.5 3B Instruct summariser + deterministic extractive fallback
│   ├── xai.py               # LIME Text Explainer, word-level diffs, 'What Changed?' & sensitivity experiments
│   ├── ml_pipeline.py       # Training, E5 embedding cache, model selection, unified analyse_petition()
│   ├── db.py                # SQLite persistence (petitions, officer_audit, duplicate_decisions)
│   ├── app.py               # FastAPI REST API + CSV batch upload
│   ├── evaluate.py          # Reproducible evaluation on held-out test set, 32-case challenge set & counterfactuals
│   └── requirements.txt
└── frontend/
    ├── src/App.jsx          # 4-tab Government Intelligence Workspace (light navy/teal theme)
    ├── src/index.css
    └── vite.config.js
```

### Core Data Flow
1. **Department Classification**: Evaluates TF-IDF (word 1–2 + char 3–5 n-grams) + Linear SVM against `intfloat/multilingual-e5-small` + Logistic Regression on the grouped validation set (zero `incident_id` leakage across splits) and deploys the higher-F1 model.
2. **Urgency Assessment**: Scores `immediate_danger`, `health_hazard`, `vulnerable_population`, `service_disruption`, `duration_severity`, and `public_exposure`, cancelling negated phrases and filtering hyperbolic emotional cues.
3. **Context-Aware Duplicate Intelligence**: Computes cosine similarity over normalized `multilingual-e5-small` embeddings, combines with calibrated location/ward agreement, temporal closeness, and prior resolution status, and classifies each top-5 match into `Potential duplicate`, `Multiple independent reports`, `Recurrence of resolved grievance`, `Similar at different locations`, or `Insufficient evidence`.
4. **Explainability & Counterfactuals**: On-demand LIME attribution (`lime_text` + intrinsic linear TF-IDF + phrase ablation) and side-by-side `"What Changed?"` re-inference without modifying original citizen records.

---

## 2. Model Selection Rationale

- **Department Classifier**: On the validation split (`n=150`, grouped by `incident_id`), `TF-IDF (Word+Char n-grams) + Linear SVM` achieved `0.9805` Macro-F1 (`0.9937` test Macro-F1, `0.024 ms` avg inference) compared to `0.9797` Macro-F1 (`0.9692` test Macro-F1) for `intfloat/multilingual-e5-small + Logistic Regression`. Validation selection automatically deployed `baseline_tfidf_svm` for fast, accurate lexical+subword routing.
- **Semantic Retrieval & Cross-Lingual Matching**: `intfloat/multilingual-e5-small` normalized embeddings are retained and cached locally for cross-lingual duplicate retrieval across English, Tamil, Tanglish, Hindi, and Telugu, where context-aware re-ranking improves held-out test F1 from `0.3246` (semantic-only) to `0.9300` (context-aware).

---

## 3. Installation & Setup

### Backend
```powershell
cd manu/backend
pip install -r requirements.txt
python data_gen.py
python ml_pipeline.py
python duplicate_intel.py
uvicorn app:app --host 127.0.0.1 --port 8001
```

### Frontend
```powershell
cd manu/frontend
npm install
npx vite --host 127.0.0.1 --port 5175
```

### Reproducible Evaluation
```powershell
cd manu/backend
$env:HF_HUB_OFFLINE="1"
python evaluate.py
```
Outputs `models/final_evaluation_report.json` and `data/challenge_set.json`.

---

## 4. Limitations

1. **Synthetic Dataset**: The 1,000-petition corpus is synthetically generated; real-world municipal portals contain noisier OCR, code-switching, and rarer edge departments.
2. **Rule-Based Multilingual Urgency**: Urgency scoring uses curated multilingual regex rules (`urgency.py`), which achieves high transparency and negation handling (`72.33%` test accuracy) but misses unseen Hindi/Telugu/Tamil phrasing not yet in the lexicon.
3. **CPU Fallback Speed**: When PyTorch runs without CUDA, `intfloat/multilingual-e5-small` encoding and LIME perturbations take ~100–400 ms per request on CPU.
4. **Local Ollama Optionality**: If Ollama (`qwen2.5:3b-instruct`) is not running on port `11434`, MANU automatically uses its deterministic extractive summariser.

---

## 5. Five-Minute Demonstration Sequence

1. **0:00 – 1:00 | Multilingual Triage (Petition Analysis tab)**: Select the Tamil or Tanglish critical sample, click **Analyse Petition**, and highlight Department confidence, Critical urgency score, supporting evidence spans, and extractive/Ollama summary.
2. **1:00 – 2:00 | Context-Aware Duplicate Intelligence**: Point out the top-5 historical matches distinguishing `Similar at different locations` (rejected due to ward conflict) from `Multiple independent reports` and `Recurrence of resolved grievance`.
3. **2:00 – 3:00 | LIME & Negation/Emotion Filtering**: Click **Explain Prediction** to display positive/negative LIME token bars, then load the `"URGENT... no leak, no fire"` sample to show emotional cues filtered and urgency kept at `Low`.
4. **3:00 – 4:00 | Interactive "What Changed?" (Explainability Lab tab)**: Compare `"The streetlight outside our school is damaged."` vs adding `"...and a live electrical wire is sparking"`, showing `Medium (16) → Critical (54)` after live re-inference.
5. **4:00 – 5:00 | Officer Workspace & Model Performance**: Confirm/reject a duplicate and update status in **Grievance Workspace** (persisted to SQLite), then open **Model Performance** to show confusion matrices, language-wise metrics, and `0.3246 → 0.9300` duplicate F1 gain.
