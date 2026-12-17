"""SQLite persistence for petition history and officer triage decisions."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path(__file__).resolve().parent / "data" / "manu.db"


def get_conn(db_path: Path = DB_PATH) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    conn = get_conn(db_path)
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS petitions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                petition_code TEXT UNIQUE NOT NULL,
                text TEXT NOT NULL,
                location TEXT,
                language TEXT,
                predicted_department TEXT NOT NULL,
                department_confidence REAL NOT NULL,
                predicted_urgency TEXT NOT NULL,
                risk_score INTEGER NOT NULL,
                summary TEXT NOT NULL,
                summary_source TEXT NOT NULL,
                analysis_json TEXT NOT NULL,
                officer_department TEXT,
                officer_urgency TEXT,
                officer_status TEXT NOT NULL DEFAULT 'Open',
                officer_notes TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS officer_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                petition_code TEXT NOT NULL,
                action TEXT NOT NULL,
                details TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS duplicate_decisions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                petition_code TEXT NOT NULL,
                candidate_petition_id TEXT NOT NULL,
                decision TEXT NOT NULL,
                notes TEXT,
                created_at TEXT NOT NULL,
                UNIQUE(petition_code, candidate_petition_id)
            );
            """
        )
        conn.commit()
    finally:
        conn.close()


def save_petition_analysis(
    petition_code: str,
    text: str,
    location: str | None,
    analysis: dict[str, Any],
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn(db_path)
    try:
        conn.execute(
            """
            INSERT INTO petitions (
                petition_code, text, location, language,
                predicted_department, department_confidence,
                predicted_urgency, risk_score,
                summary, summary_source, analysis_json,
                officer_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
            """,
            (
                petition_code,
                text,
                location or "",
                analysis.get("language_hint", "auto"),
                analysis["department"],
                float(analysis["department_confidence"]),
                analysis["urgency"],
                int(analysis["risk_score"]),
                analysis["summary"]["summary"],
                analysis["summary"]["source"],
                json.dumps(analysis, ensure_ascii=False),
                now,
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return get_petition(petition_code, db_path)  # type: ignore[return-value]


def list_petitions(
    department: str | None = None,
    urgency: str | None = None,
    status: str | None = None,
    search: str | None = None,
    limit: int = 100,
    db_path: Path = DB_PATH,
) -> list[dict[str, Any]]:
    conn = get_conn(db_path)
    try:
        clauses: list[str] = []
        params: list[Any] = []
        if department:
            clauses.append("COALESCE(officer_department, predicted_department) = ?")
            params.append(department)
        if urgency:
            clauses.append("COALESCE(officer_urgency, predicted_urgency) = ?")
            params.append(urgency)
        if status:
            clauses.append("officer_status = ?")
            params.append(status)
        if search and search.strip():
            like = f"%{search.strip()}%"
            clauses.append("(text LIKE ? OR petition_code LIKE ? OR location LIKE ?)")
            params.extend([like, like, like])
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM petitions {where} ORDER BY id DESC LIMIT ?",
            [*params, limit],
        ).fetchall()
        results = []
        for r in rows:
            d = _row_to_dict(r)
            dup_rows = conn.execute(
                "SELECT candidate_petition_id, decision, notes, created_at FROM duplicate_decisions WHERE petition_code = ?",
                (d["petition_code"],),
            ).fetchall()
            d["duplicate_decisions"] = [dict(dr) for dr in dup_rows]
            results.append(d)
        return results
    finally:
        conn.close()


def get_petition(petition_code: str, db_path: Path = DB_PATH) -> dict[str, Any] | None:
    conn = get_conn(db_path)
    try:
        row = conn.execute(
            "SELECT * FROM petitions WHERE petition_code = ?",
            (petition_code,),
        ).fetchone()
        if not row:
            return None
        d = _row_to_dict(row)
        dup_rows = conn.execute(
            "SELECT candidate_petition_id, decision, notes, created_at FROM duplicate_decisions WHERE petition_code = ?",
            (petition_code,),
        ).fetchall()
        d["duplicate_decisions"] = [dict(r) for r in dup_rows]
        return d
    finally:
        conn.close()


def save_duplicate_decision(
    petition_code: str,
    candidate_petition_id: str,
    decision: str,
    notes: str | None = None,
    db_path: Path = DB_PATH,
) -> dict[str, Any] | None:
    """Record officer confirmation or rejection of a suggested duplicate without deleting or merging."""
    if decision not in ("confirmed", "rejected"):
        raise ValueError("decision must be 'confirmed' or 'rejected'")
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn(db_path)
    try:
        existing = conn.execute(
            "SELECT petition_code FROM petitions WHERE petition_code = ?",
            (petition_code,),
        ).fetchone()
        if not existing:
            return None
        conn.execute(
            """
            INSERT INTO duplicate_decisions (petition_code, candidate_petition_id, decision, notes, created_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(petition_code, candidate_petition_id)
            DO UPDATE SET decision = excluded.decision, notes = excluded.notes, created_at = excluded.created_at
            """,
            (petition_code, candidate_petition_id, decision, notes, now),
        )
        conn.execute(
            "INSERT INTO officer_audit (petition_code, action, details, created_at) VALUES (?, ?, ?, ?)",
            (
                petition_code,
                "duplicate_decision",
                json.dumps({"candidate_petition_id": candidate_petition_id, "decision": decision, "notes": notes}),
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return get_petition(petition_code, db_path)


def update_officer_decision(
    petition_code: str,
    officer_department: str | None = None,
    officer_urgency: str | None = None,
    officer_status: str | None = None,
    officer_notes: str | None = None,
    db_path: Path = DB_PATH,
) -> dict[str, Any] | None:
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn(db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM petitions WHERE petition_code = ?",
            (petition_code,),
        ).fetchone()
        if not existing:
            return None

        new_dept = officer_department if officer_department is not None else existing["officer_department"]
        new_urg = officer_urgency if officer_urgency is not None else existing["officer_urgency"]
        new_stat = officer_status if officer_status is not None else existing["officer_status"]
        new_notes = officer_notes if officer_notes is not None else existing["officer_notes"]

        conn.execute(
            """
            UPDATE petitions
            SET officer_department = ?, officer_urgency = ?,
                officer_status = ?, officer_notes = ?, updated_at = ?
            WHERE petition_code = ?
            """,
            (new_dept, new_urg, new_stat, new_notes, now, petition_code),
        )
        conn.execute(
            "INSERT INTO officer_audit (petition_code, action, details, created_at) VALUES (?, ?, ?, ?)",
            (
                petition_code,
                "officer_decision",
                json.dumps(
                    {
                        "department": new_dept,
                        "urgency": new_urg,
                        "status": new_stat,
                        "notes": new_notes,
                    }
                ),
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return get_petition(petition_code, db_path)


def next_petition_code(db_path: Path = DB_PATH) -> str:
    conn = get_conn(db_path)
    try:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM petitions").fetchone()
        n = int(row["cnt"]) + 1 if row else 1
        return f"LIVE-{n:04d}"
    finally:
        conn.close()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["analysis"] = json.loads(d.pop("analysis_json"))
    return d
