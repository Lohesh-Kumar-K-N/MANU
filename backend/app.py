"""FastAPI backend for MANU (மனு) — Explainable Multilingual Petition Triage Engine."""

from __future__ import annotations

import csv
import io
import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from data_gen import DEPARTMENTS
from db import (
    get_petition,
    init_db,
    list_petitions,
    next_petition_code,
    save_duplicate_decision,
    save_petition_analysis,
    update_officer_decision,
)
from ml_pipeline import (
    DATA_DIR,
    MODELS_DIR,
    analyse_petition,
    compare_what_changed,
    explain_petition_local,
    get_engine,
    get_xai_experiments,
)

app = FastAPI(
    title="MANU (மனு) Petition Triage API",
    version="1.0.0",
    description="Explainable Multilingual Petition Triage Engine for Citizen Grievances",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AnalyseRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=4000)
    location: str | None = Field(default=None, max_length=120)
    submission_date: str | None = Field(default=None, max_length=20)
    save_to_db: bool = True
    use_ollama: bool = True


class DecisionRequest(BaseModel):
    officer_department: str | None = None
    officer_urgency: str | None = None
    officer_status: str | None = None
    officer_notes: str | None = None


class DuplicateDecisionRequest(BaseModel):
    candidate_petition_id: str = Field(..., min_length=2, max_length=64)
    decision: str = Field(..., pattern="^(confirmed|rejected)$")
    notes: str | None = Field(default=None, max_length=500)


class ExplainRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=4000)
    num_features: int = Field(default=10, ge=3, le=20)
    num_samples: int = Field(default=160, ge=50, le=500)


class WhatChangedRequest(BaseModel):
    original_text: str = Field(..., min_length=5, max_length=4000)
    modified_text: str = Field(..., min_length=5, max_length=4000)
    location: str | None = Field(default=None, max_length=120)
    submission_date: str | None = Field(default=None, max_length=20)


SAMPLE_PETITIONS = [
    {
        "label": "EN • Critical (Live Wire / School)",
        "language": "en",
        "location": "Adyar Ward 173",
        "text": "Live 11kV overhead electric wire snapped and is sparking on the wet road outside Government School in Adyar Ward 173. Immediate danger of electrocution.",
    },
    {
        "label": "TA • Critical (Sewage in Drinking Water)",
        "language": "ta",
        "location": "Mylapore Ward 125",
        "text": "Mylapore Ward 125 பகுதியில் குடிநீர் குழாயில் கழிவுநீர் கலந்து வருகிறது. கடந்த 3 நாட்களாக குழந்தைகள் மற்றும் முதியவர்களுக்கு வாந்தி, வயிற்றுப்போக்கு ஏற்பட்டுள்ளது.",
    },
    {
        "label": "Tanglish • High (Potholes / Ambulance)",
        "language": "tanglish",
        "location": "Velachery Ward 179",
        "text": "Velachery Ward 179 hospital gate munnadi full ah potholes and waterlogging, ambulance kooda slow ah poguthu, daily bike skid aaguthu.",
    },
    {
        "label": "EN • Negation & Emotion (Low Risk)",
        "language": "en",
        "location": "T. Nagar Ward 136",
        "text": "URGENT PLEASE HELP IMMEDIATELY!! This is ruining my life! Requesting a routine water meter billing name correction in T. Nagar Ward 136. Note: there is no leak, no fire, and no danger to life.",
    },
    {
        "label": "HI • Critical (Dengue Outbreak)",
        "language": "hi",
        "location": "Royapuram Ward 52",
        "text": "Royapuram Ward 52 में 48 घंटे के भीतर डेंगू बुखार के 14 मरीज अस्पताल में भर्ती हुए हैं, तुरंत मेडिकल कैंप की जरूरत है।",
    },
    {
        "label": "TE • High (Bus Route Cancelled)",
        "language": "te",
        "location": "Tambaram East",
        "text": "Tambaram East మీదుగా వెళ్లే ఉదయం బస్సులు 4 రోజులుగా రద్దు చేయబడ్డాయి, విద్యార్థులు ఇబ్బంది పడుతున్నారు.",
    },
    {
        "label": "Tanglish • High (Fake Patta)",
        "language": "tanglish",
        "location": "Chromepet Ward 12",
        "text": "Chromepet Ward 12 la enga land ku fake document vechu patta transfer pannitaanga, udane freeze pannunga!",
    },
    {
        "label": "EN • High (Girls School Safety)",
        "language": "en",
        "location": "Anna Nagar Ward 101",
        "text": "Repeated chain snatching and eve-teasing near Anna Nagar Ward 101 girls high school between 4 PM and 6 PM; CCTV cameras are broken.",
    },
]


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    if (MODELS_DIR / "benchmark_report.json").exists():
        get_engine()


@app.get("/api/health")
def health() -> dict[str, Any]:
    ready = (MODELS_DIR / "benchmark_report.json").exists()
    return {
        "status": "ok",
        "models_ready": ready,
        "departments": DEPARTMENTS,
    }


@app.get("/api/sample-petitions")
def get_samples() -> list[dict[str, str]]:
    return SAMPLE_PETITIONS


@app.post("/api/analyse")
def analyse(req: AnalyseRequest) -> dict[str, Any]:
    try:
        result = analyse_petition(
            text=req.text.strip(),
            location=req.location,
            submission_date=req.submission_date,
            use_ollama=req.use_ollama,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    saved_record = None
    if req.save_to_db:
        code = next_petition_code()
        saved_record = save_petition_analysis(
            petition_code=code,
            text=req.text.strip(),
            location=req.location,
            analysis=result,
        )
    return {
        "petition_code": saved_record["petition_code"] if saved_record else None,
        "record": saved_record,
        "analysis": result,
    }


@app.post("/api/analyse-batch")
async def analyse_batch(
    file: UploadFile = File(...),
    save_to_db: bool = Query(default=True),
) -> dict[str, Any]:
    """Process a CSV batch of petitions (columns: text, optional location/district/locality/ward/submission_date)."""
    raw = await file.read()
    try:
        decoded = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw.decode("latin-1")

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames or "text" not in [f.strip().lower() for f in reader.fieldnames]:
        raise HTTPException(status_code=400, detail="CSV must contain a 'text' column.")

    # Normalize header keys
    field_map = {f.strip().lower(): f for f in reader.fieldnames}
    results = []
    for row in reader:
        txt = (row.get(field_map["text"]) or "").strip()
        if len(txt) < 5:
            continue
        loc_parts = []
        for col in ("district", "locality", "ward", "location"):
            if col in field_map and row.get(field_map[col]):
                val = row[field_map[col]].strip()
                if val and val not in loc_parts:
                    loc_parts.append(val)
        loc = ", ".join(loc_parts) if loc_parts else None
        sub_date = row.get(field_map["submission_date"], "").strip() if "submission_date" in field_map else None

        res = analyse_petition(text=txt, location=loc, submission_date=sub_date or None, use_ollama=False)
        code = None
        if save_to_db:
            code = next_petition_code()
            save_petition_analysis(petition_code=code, text=txt, location=loc, analysis=res)
        results.append(
            {
                "petition_code": code,
                "text": txt,
                "location": loc,
                "department": res["department"],
                "department_confidence": res["department_confidence"],
                "urgency": res["urgency"],
                "risk_score": res["risk_score"],
                "summary": res["summary"]["summary"],
                "top_duplicate": res["duplicates"][0] if res["duplicates"] else None,
            }
        )
        if len(results) >= 100:
            break

    return {"processed_count": len(results), "results": results}


@app.get("/api/petitions")
def get_petitions(
    department: str | None = Query(default=None),
    urgency: str | None = Query(default=None),
    status: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[dict[str, Any]]:
    return list_petitions(department=department, urgency=urgency, status=status, search=search, limit=limit)


@app.get("/api/petitions/{petition_code}")
def get_petition_detail(petition_code: str) -> dict[str, Any]:
    item = get_petition(petition_code)
    if not item:
        raise HTTPException(status_code=404, detail="Petition not found")
    return item


@app.patch("/api/petitions/{petition_code}/decision")
def decide_petition(petition_code: str, req: DecisionRequest) -> dict[str, Any]:
    updated = update_officer_decision(
        petition_code=petition_code,
        officer_department=req.officer_department,
        officer_urgency=req.officer_urgency,
        officer_status=req.officer_status,
        officer_notes=req.officer_notes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Petition not found")
    return updated


@app.post("/api/petitions/{petition_code}/duplicate-decision")
def decide_duplicate(petition_code: str, req: DuplicateDecisionRequest) -> dict[str, Any]:
    updated = save_duplicate_decision(
        petition_code=petition_code,
        candidate_petition_id=req.candidate_petition_id,
        decision=req.decision,
        notes=req.notes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Petition not found")
    return updated


@app.post("/api/xai/explain")
def xai_explain(req: ExplainRequest) -> dict[str, Any]:
    return explain_petition_local(
        text=req.text.strip(),
        num_features=req.num_features,
        num_samples=req.num_samples,
    )


@app.post("/api/xai/what-changed")
def xai_what_changed(req: WhatChangedRequest) -> dict[str, Any]:
    return compare_what_changed(
        original_text=req.original_text.strip(),
        modified_text=req.modified_text.strip(),
        location=req.location,
        submission_date=req.submission_date,
    )


@app.get("/api/xai/experiments")
def xai_experiments() -> dict[str, Any]:
    return get_xai_experiments(force=False)


@app.get("/api/benchmarks")
def get_benchmarks() -> dict[str, Any]:
    bench_path = MODELS_DIR / "benchmark_report.json"
    ds_path = DATA_DIR / "dataset_summary.json"
    dup_path = MODELS_DIR / "duplicate_eval_report.json"
    if not bench_path.exists():
        raise HTTPException(status_code=404, detail="Benchmark report not found")
    return {
        "benchmark": json.loads(bench_path.read_text(encoding="utf-8")),
        "dataset_summary": json.loads(ds_path.read_text(encoding="utf-8")) if ds_path.exists() else {},
        "duplicate_eval": json.loads(dup_path.read_text(encoding="utf-8")) if dup_path.exists() else {},
    }
