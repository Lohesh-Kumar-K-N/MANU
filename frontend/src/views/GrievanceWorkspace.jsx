import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Inbox,
  RefreshCw,
  Save,
  Search,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import {
  Badge,
  EmptyState,
  UrgencyBadge,
  formatDateShort,
  formatPercent,
  statusVariant,
} from "../components/ui";
import "./GrievanceWorkspace.css";

const URGENCIES = ["Critical", "High", "Medium", "Low"];
const STATUSES = ["Open", "In Progress", "Escalated", "Resolved"];

export default function GrievanceWorkspace({
  departments = [],
  initialCode = null,
  onNotify,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCode, setSelectedCode] = useState(initialCode);
  const [detail, setDetail] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [filterUrgency, setFilterUrgency] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Officer form state
  const [offDept, setOffDept] = useState("");
  const [offUrgency, setOffUrgency] = useState("");
  const [offStatus, setOffStatus] = useState("Open");
  const [offNotes, setOffNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listPetitions({
        department: filterDept || undefined,
        urgency: filterUrgency || undefined,
        status: filterStatus || undefined,
        search: search.trim() || undefined,
      });
      setItems(Array.isArray(data) ? data : []);
      if (Array.isArray(data) && data.length > 0) {
        setSelectedCode((prev) => {
          if (initialCode && data.some((x) => x.petition_code === initialCode)) {
            return initialCode;
          }
          if (prev && data.some((x) => x.petition_code === prev)) {
            return prev;
          }
          return data[0].petition_code;
        });
      } else {
        setSelectedCode(null);
        setDetail(null);
      }
    } catch (err) {
      onNotify(err.message || "Failed to load petitions", "error");
    } finally {
      setLoading(false);
    }
  }, [filterDept, filterUrgency, filterStatus, search, initialCode, onNotify]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    if (initialCode) setSelectedCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    if (!selectedCode) {
      setDetail(null);
      return;
    }
    const localMatch = items.find((i) => i.petition_code === selectedCode);
    if (localMatch) {
      setDetail(localMatch);
      setOffDept(localMatch.officer_department || localMatch.predicted_department || "");
      setOffUrgency(localMatch.officer_urgency || localMatch.predicted_urgency || "");
      setOffStatus(localMatch.officer_status || "Open");
      setOffNotes(localMatch.officer_notes || "");
    }
    api
      .getPetition(selectedCode)
      .then((d) => {
        setDetail(d);
        setOffDept(d.officer_department || d.predicted_department || "");
        setOffUrgency(d.officer_urgency || d.predicted_urgency || "");
        setOffStatus(d.officer_status || "Open");
        setOffNotes(d.officer_notes || "");
      })
      .catch(() => {});
  }, [selectedCode, items]);

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      const updated = await api.saveOfficerDecision(detail.petition_code, {
        officer_department: offDept || null,
        officer_urgency: offUrgency || null,
        officer_status: offStatus,
        officer_notes: offNotes,
      });
      setDetail(updated);
      setItems((prev) =>
        prev.map((it) => (it.petition_code === updated.petition_code ? updated : it))
      );
      onNotify(`Saved officer decision for ${detail.petition_code}`);
    } catch (err) {
      onNotify(err.message || "Failed to save decision", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDupDecision = async (candidateId, decision) => {
    if (!detail) return;
    try {
      const updated = await api.saveDuplicateDecision(detail.petition_code, {
        candidate_petition_id: candidateId,
        decision,
      });
      setDetail(updated);
      setItems((prev) =>
        prev.map((it) => (it.petition_code === updated.petition_code ? updated : it))
      );
      onNotify(`Marked ${candidateId} as ${decision}`);
    } catch (err) {
      onNotify(err.message || "Failed to save duplicate decision", "error");
    }
  };

  const dupDecisionMap = {};
  (detail?.duplicate_decisions || []).forEach((d) => {
    dupDecisionMap[d.candidate_petition_id] = d.decision;
  });

  const duplicates = detail?.analysis?.duplicates || [];

  return (
    <div className="workspace-grid">
      {/* Left Queue */}
      <aside className="panel" style={{ overflow: "hidden" }}>
        <div className="panel-header">
          <h2 className="panel-title">
            <Inbox size={16} />
            Grievance Queue ({items.length})
          </h2>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={fetchList}
            aria-label="Refresh queue"
          >
            <RefreshCw size={14} />
          </button>
        </div>

        <div className="ws-toolbar">
          <div style={{ position: "relative" }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--ink-muted)",
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              type="search"
              placeholder="Search code, text, or ward..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="ws-filters">
            <select
              className="select"
              aria-label="Filter by department"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
            >
              <option value="">All Depts</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter by urgency"
              value={filterUrgency}
              onChange={(e) => setFilterUrgency(e.target.value)}
            >
              <option value="">All Urgency</option>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All Status</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="ws-list">
          {loading && items.length === 0 ? (
            <div style={{ padding: 20, color: "var(--ink-muted)", fontSize: 13 }}>
              Loading persisted petitions...
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No matching petitions"
              description="Analyse a petition in Triage with 'Save to Workspace' enabled, or adjust your filters."
            />
          ) : (
            items.map((item) => {
              const effectiveDept = item.officer_department || item.predicted_department;
              const effectiveUrg = item.officer_urgency || item.predicted_urgency;
              const isSelected = item.petition_code === selectedCode;
              return (
                <button
                  key={item.petition_code}
                  type="button"
                  className={`ws-item ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedCode(item.petition_code)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-ink)" }}>
                      {item.petition_code}
                    </span>
                    <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                      <UrgencyBadge urgency={effectiveUrg} />
                      <Badge variant={statusVariant(item.officer_status)}>{item.officer_status}</Badge>
                    </div>
                  </div>
                  <div className="ws-item-snippet">{item.text}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--ink-muted)" }}>
                    <span>{effectiveDept}</span>
                    <span>{formatDateShort(item.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Detail Inspector */}
      <section>
        {!detail ? (
          <div className="panel">
            <EmptyState
              icon={ClipboardCheck}
              title="Select a Petition to Review"
              description="Choose a grievance from the queue to inspect AI routing, override department/urgency, update status, and confirm or reject duplicate matches."
            />
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="reveal">
            {/* Petition Record Header & Text */}
            <div className="panel">
              <div className="panel-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: 15 }}>
                    {detail.petition_code}
                  </span>
                  <Badge variant={statusVariant(detail.officer_status)}>{detail.officer_status}</Badge>
                  <UrgencyBadge
                    urgency={detail.officer_urgency || detail.predicted_urgency}
                    score={detail.risk_score}
                  />
                </div>
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  Updated {formatDateShort(detail.updated_at)}
                </span>
              </div>

              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--ink-primary)" }}>
                  {detail.text}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px 18px",
                    fontSize: 12.5,
                    color: "var(--ink-secondary)",
                    padding: "10px 12px",
                    background: "var(--bg-canvas)",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <span>
                    <strong>AI Dept:</strong> {detail.predicted_department} (
                    <span className="mono">{formatPercent(detail.department_confidence)}</span>)
                  </span>
                  <span>
                    <strong>AI Urgency:</strong> {detail.predicted_urgency} (
                    <span className="mono">{detail.risk_score}</span>)
                  </span>
                  {detail.location && (
                    <span>
                      <strong>Location:</strong> {detail.location}
                    </span>
                  )}
                </div>

                <div>
                  <p className="section-label">Summary ({detail.summary_source})</p>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-secondary)" }}>{detail.summary}</p>
                </div>
              </div>
            </div>

            {/* Officer Triage Decision Form */}
            <form className="panel" onSubmit={handleSaveDecision}>
              <div className="panel-header">
                <h3 className="panel-title">
                  <ClipboardCheck size={16} />
                  Officer Triage Decision
                </h3>
                <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
                  <Save size={14} />
                  {saving ? "Saving..." : "Save Decision"}
                </button>
              </div>
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="ws-decision-grid">
                  <div className="field">
                    <label className="field-label" htmlFor="off-dept">
                      Assigned Department
                    </label>
                    <select
                      id="off-dept"
                      className="select"
                      value={offDept}
                      onChange={(e) => setOffDept(e.target.value)}
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="off-urg">
                      Urgency Override
                    </label>
                    <select
                      id="off-urg"
                      className="select"
                      value={offUrgency}
                      onChange={(e) => setOffUrgency(e.target.value)}
                    >
                      {URGENCIES.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="off-status">
                      Case Status
                    </label>
                    <select
                      id="off-status"
                      className="select"
                      value={offStatus}
                      onChange={(e) => setOffStatus(e.target.value)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="off-notes">
                    Officer Audit Notes
                  </label>
                  <textarea
                    id="off-notes"
                    className="textarea"
                    rows={3}
                    placeholder="Record field inspection notes, escalation rationale, or resolution remarks..."
                    value={offNotes}
                    onChange={(e) => setOffNotes(e.target.value)}
                  />
                </div>
              </div>
            </form>

            {/* Duplicate Review */}
            {duplicates.length > 0 && (
              <div className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">Suggested Historical Matches ({duplicates.length})</h3>
                </div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {duplicates.map((dup) => {
                    const dec = dupDecisionMap[dup.petition_id];
                    return (
                      <div
                        key={dup.petition_id}
                        style={{
                          padding: 12,
                          borderRadius: "var(--radius-md)",
                          border: "1px solid var(--border-subtle)",
                          background: "var(--bg-canvas)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="mono" style={{ fontWeight: 700, fontSize: 12.5 }}>
                              {dup.petition_id}
                            </span>
                            <Badge variant="neutral">{dup.classification}</Badge>
                            {dec && (
                              <Badge variant={dec === "confirmed" ? "low" : "critical"}>
                                Officer: {dec}
                              </Badge>
                            )}
                          </div>
                          <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                            Sim {formatPercent(dup.semantic_similarity)} · Ctx {formatPercent(dup.context_score)}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>{dup.text_snippet}</div>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${dec === "confirmed" ? "btn-primary" : ""}`}
                            onClick={() => handleDupDecision(dup.petition_id, "confirmed")}
                          >
                            <CheckCircle2 size={13} />
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleDupDecision(dup.petition_id, "rejected")}
                          >
                            <XCircle size={13} />
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
