"""Summarisation and readable explanation via local Ollama (Qwen2.5 3B Instruct) with deterministic extractive fallback."""

from __future__ import annotations

import os
import re
from typing import Any

import httpx

OLLAMA_URL = os.getenv("MANU_OLLAMA_URL", "http://localhost:11434/api/generate")
OLLAMA_MODEL = os.getenv("MANU_OLLAMA_MODEL", "qwen2.5:3b-instruct")


def _extractive_fallback(
    text: str,
    department: str,
    urgency: str,
    evidence_phrases: list[str],
    location: str | None = None,
) -> dict[str, Any]:
    """Deterministic, factually grounded extractive summarisation fallback."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    # Split into sentences and pick the most informative first sentence (<= 160 chars)
    sentences = [s.strip() for s in re.split(r"(?<=[.!?।])\s+", cleaned) if s.strip()]
    core = sentences[0] if sentences else cleaned
    # Strip hyperbolic emotional openers if present
    core = re.sub(
        r"^(?:URGENT PLEASE HELP IMMEDIATELY!!|EMERGENCY!!|Romba tension ah iruku!!)\s*",
        "",
        core,
        flags=re.IGNORECASE,
    ).strip()
    if len(core) > 155:
        core = core[:152].rsplit(" ", 1)[0] + "..."

    loc_note = f" in {location}" if location else ""
    if evidence_phrases:
        ev_str = ", ".join(f'"{p}"' for p in evidence_phrases[:3])
        explanation = (
            f"Routed to {department} with {urgency} urgency{loc_note} "
            f"based on extracted indicators: {ev_str}."
        )
    else:
        explanation = (
            f"Routed to {department} with {urgency} urgency{loc_note} "
            f"as a routine non-emergency citizen request."
        )

    return {
        "summary": core,
        "explanation": explanation,
        "source": "extractive_fallback",
        "model": "deterministic-extractive",
    }


def summarise_petition(
    text: str,
    department: str,
    urgency: str,
    evidence_phrases: list[str],
    location: str | None = None,
    use_ollama: bool = True,
) -> dict[str, Any]:
    """Generate a concise factually grounded one-line summary and readable explanation."""
    if not use_ollama:
        return _extractive_fallback(text, department, urgency, evidence_phrases, location)

    ev_list = ", ".join(evidence_phrases[:4]) if evidence_phrases else "none"
    prompt = (
        "You are a factual civic grievance triage assistant. "
        "Given the citizen petition below, write:\n"
        "1) SUMMARY: One concise factual sentence (max 24 words) stating the core issue and location without inventing facts.\n"
        "2) EXPLANATION: One concise sentence explaining why it belongs to "
        f"{department} at {urgency} urgency (evidence: {ev_list}).\n\n"
        f"Petition: {text}\n\n"
        "Respond strictly as:\nSUMMARY: <text>\nEXPLANATION: <text>"
    )

    try:
        with httpx.Client(timeout=4.0) as client:
            resp = client.post(
                OLLAMA_URL,
                json={
                    "model": OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False,
                    "options": {"temperature": 0.1, "num_predict": 120},
                },
            )
            if resp.status_code == 200:
                raw = resp.json().get("response", "").strip()
                sum_m = re.search(r"SUMMARY:\s*(.+)", raw)
                exp_m = re.search(r"EXPLANATION:\s*(.+)", raw)
                if sum_m and exp_m:
                    return {
                        "summary": sum_m.group(1).strip(),
                        "explanation": exp_m.group(1).strip(),
                        "source": "ollama",
                        "model": OLLAMA_MODEL,
                    }
    except Exception:
        pass

    return _extractive_fallback(text, department, urgency, evidence_phrases, location)
