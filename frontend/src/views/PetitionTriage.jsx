import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  GitCompare,
  Layers,
  MapPin,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import {
  Badge,
  DossierSkeleton,
  EmptyState,
  MeterBar,
  UrgencyBadge,
  formatPercent,
} from "../components/ui";
import "./PetitionTriage.css";

const DIMENSION_LABELS = {
  immediate_danger: "Immediate Danger",
  health_hazard: "Health Hazard",
  vulnerable_population: "Vulnerable Population",
  service_disruption: "Service Disruption",
  duration_severity: "Duration Severity",
  public_exposure: "Public Exposure",
};

function dupCategoryBadge(category) {
  switch (category) {
    case "Potential duplicate":
      return "high";
    case "Recurrence of resolved grievance":
      return "critical";
    case "Multiple independent reports":
      return "medium";
    case "Similar at different locations":
      return "accent";
    default:
      return "neutral";
  }
}

export default function PetitionTriage({ onNotify, onOpenWorkspace, onSendToLab }) {
  const [mode, setMode] = useState("single"); // 'single' | 'batch'
  const [samples, setSamples] = useState([]);
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(null);

  const [text, setText] = useState("");
  const [location, setLocation] = useState("");
  const [submissionDate, setSubmissionDate] = useState("");
  const [saveToDb, setSaveToDb] = useState(true);
  const [useOllama, setUseOllama] = useState(true);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const [limeLoading, setLimeLoading] = useState(false);
  const [limeData, setLimeData] = useState(null);
  const [dupDecisions, setDupDecisions] = useState({});
  const [expandedDup, setExpandedDup] = useState({});

  // Batch CSV state
  const [batchFile, setBatchFile] = useState(null);
  const [batchSaveToDb, setBatchSaveToDb] = useState(true);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    api
      .getSamples()
      .then((list) => setSamples(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);

  const handleSelectSample = (sample, idx) => {
    setSelectedSampleIdx(idx);
    setText(sample.text);
    setLocation(sample.location || "");
    setLimeData(null);
  };

  const handleAnalyse = async (e) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 5) {
      onNotify("Please enter at least 5 characters of petition text.", "error");
      return;
    }
    setLoading(true);
    setLimeData(null);
    setDupDecisions({});
    setExpandedDup({});
    try {
      const data = await api.analysePetition({
        text: trimmed,
        location: location.trim() || null,
        submission_date: submissionDate.trim() || null,
        save_to_db: saveToDb,
        use_ollama: useOllama,
      });
      setResult(data);
      if (data.petition_code) {
        onNotify(`Analysed & saved as ${data.petition_code}`);
      }
    } catch (err) {
      onNotify(err.message || "Failed to analyse petition", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleRunLime = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setLimeLoading(true);
    try {
      const data = await api.explainLocal({
        text: trimmed,
        num_features: 10,
        num_samples: 160,
      });
      setLimeData(data);
    } catch (err) {
      onNotify(err.message || "LIME explanation failed", "error");
    } finally {
      setLimeLoading(false);
    }
  };

  const handleDuplicateDecision = async (candidateId, decision) => {
    if (!result?.petition_code) return;
    try {
      await api.saveDuplicateDecision(result.petition_code, {
        candidate_petition_id: candidateId,
        decision,
      });
      setDupDecisions((prev) => ({ ...prev, [candidateId]: decision }));
      onNotify(`Marked ${candidateId} as ${decision}`);
    } catch (err) {
      onNotify(err.message || "Could not save duplicate decision", "error");
    }
  };

  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    if (!batchFile) {
      onNotify("Select a CSV file containing a 'text' column.", "error");
      return;
    }
    setBatchLoading(true);
    try {
      const data = await api.analyseBatch(batchFile, batchSaveToDb);
      setBatchResult(data);
      onNotify(`Processed ${data.processed_count} petitions from CSV.`);
    } catch (err) {
      onNotify(err.message || "Batch upload failed", "error");
    } finally {
      setBatchLoading(false);
    }
  };

  const analysis = result?.analysis;
  const urgencyBreakdown = analysis?.urgency_breakdown;

  return (
    <div className="triage-grid">
      {/* Left Column: Intake Composer */}
      <aside className="panel triage-composer-sticky">
        <div className="panel-header">
          <h2 className="panel-title">
            <Layers size={16} />
            Petition Intake
          </h2>
          <div className="composer-mode-switch" role="tablist" aria-label="Intake mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "single"}
              className={`composer-mode-btn ${mode === "single" ? "is-active" : ""}`}
              onClick={() => setMode("single")}
            >
              Single
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "batch"}
              className={`composer-mode-btn ${mode === "batch" ? "is-active" : ""}`}
              onClick={() => setMode("batch")}
            >
              Batch CSV
            </button>
          </div>
        </div>

        <div className="panel-body">
          {mode === "single" ? (
            <form onSubmit={handleAnalyse} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {samples.length > 0 && (
                <div>
                  <p className="section-label">Multilingual Samples</p>
                  <div className="sample-strip">
                    {samples.map((s, idx) => (
                      <button
                        key={s.label}
                        type="button"
                        className={`sample-chip ${selectedSampleIdx === idx ? "is-selected" : ""}`}
                        onClick={() => handleSelectSample(s, idx)}
                        title={s.text}
                      >
                        <span className="sample-lang">{s.language}</span>
                        <span>{s.label.split("•")[1]?.trim() || s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="petition-text">
                  <span>Citizen Grievance Text</span>
                  <span className="mono" style={{ fontWeight: 400, color: "var(--ink-muted)" }}>
                    {text.length} chars
                  </span>
                </label>
                <textarea
                  id="petition-text"
                  className="textarea"
                  rows={6}
                  placeholder="Enter petition in English, Tamil (தமிழ்), Tanglish, Hindi (हिन्दी), or Telugu (తెలుగు)..."
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setSelectedSampleIdx(null);
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      handleAnalyse();
                    }
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 10 }}>
                <div className="field">
                  <label className="field-label" htmlFor="petition-location">
                    Ward / Locality (optional)
                  </label>
                  <input
                    id="petition-location"
                    className="input"
                    type="text"
                    placeholder="e.g. Adyar Ward 173"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="petition-date">
                    Date
                  </label>
                  <input
                    id="petition-date"
                    className="input"
                    type="date"
                    value={submissionDate}
                    onChange={(e) => setSubmissionDate(e.target.value)}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px 18px",
                  padding: "10px 12px",
                  background: "var(--bg-canvas)",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: 12.5,
                }}
              >
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={saveToDb}
                    onChange={(e) => setSaveToDb(e.target.checked)}
                  />
                  <span>Save to Workspace</span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={useOllama}
                    onChange={(e) => setUseOllama(e.target.checked)}
                  />
                  <span>Ollama Summary (with fallback)</span>
                </label>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading}
                  style={{ flex: 1 }}
                >
                  <Sparkles size={15} />
                  {loading ? "Analysing Petition..." : "Analyse Petition"}
                </button>
                {text && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setText("");
                      setLocation("");
                      setSelectedSampleIdx(null);
                      setResult(null);
                      setLimeData(null);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleBatchSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <label
                className={`dropzone ${dragActive ? "is-drag" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) setBatchFile(f);
                }}
              >
                <input
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: "none" }}
                  onChange={(e) => setBatchFile(e.target.files?.[0] || null)}
                />
                <Upload size={22} style={{ color: "var(--accent-ink)", marginBottom: 6 }} />
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                  {batchFile ? batchFile.name : "Drop CSV file or click to browse"}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                  Requires a <code>text</code> column; optional <code>location</code>, <code>ward</code>, <code>submission_date</code>
                </div>
              </label>

              <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={batchSaveToDb}
                  onChange={(e) => setBatchSaveToDb(e.target.checked)}
                />
                <span>Persist batch records to SQLite Workspace</span>
              </label>

              <button type="submit" className="btn btn-primary" disabled={batchLoading || !batchFile}>
                <FileSpreadsheet size={15} />
                {batchLoading ? "Processing CSV..." : "Run Batch Triage"}
              </button>
            </form>
          )}
        </div>
      </aside>

      {/* Right Column: Triage Dossier or Batch Results */}
      <section aria-live="polite">
        {mode === "batch" ? (
          batchResult ? (
            <div className="panel reveal">
              <div className="panel-header">
                <h3 className="panel-title">
                  <FileSpreadsheet size={16} />
                  Batch Triage Results ({batchResult.processed_count})
                </h3>
                {batchSaveToDb && (
                  <button className="btn btn-sm" onClick={() => onOpenWorkspace()}>
                    Open Workspace <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--ink-muted)" }}>
                      <th style={{ padding: "10px 14px" }}>Code</th>
                      <th style={{ padding: "10px 14px" }}>Department</th>
                      <th style={{ padding: "10px 14px" }}>Urgency</th>
                      <th style={{ padding: "10px 14px" }}>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResult.results.map((r, i) => (
                      <tr key={r.petition_code || i} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                        <td className="mono" style={{ padding: "10px 14px", fontWeight: 600 }}>
                          {r.petition_code || `#${i + 1}`}
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <div style={{ fontWeight: 600 }}>{r.department}</div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            {formatPercent(r.department_confidence)}
                          </div>
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <UrgencyBadge urgency={r.urgency} score={r.risk_score} />
                        </td>
                        <td style={{ padding: "10px 14px", color: "var(--ink-secondary)", maxWidth: 420 }}>
                          {r.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="panel">
              <EmptyState
                icon={FileSpreadsheet}
                title="Batch CSV Intake Ready"
                description="Upload a municipal CSV export (up to 100 rows per batch) to classify departments, score 6-dimension urgency, and detect historical duplicates in one pass."
              />
            </div>
          )
        ) : loading ? (
          <DossierSkeleton />
        ) : !analysis ? (
          <div className="panel">
            <EmptyState
              icon={SearchCheck}
              title="Ready for Multilingual Triage"
              description="Select a sample grievance on the left or paste a citizen petition in English, Tamil, Tanglish, Hindi, or Telugu. MANU routes the department, scores contextual urgency, filters hyperbolic emotion, and checks historical duplicates."
            />
          </div>
        ) : (
          <div className="dossier-stack reveal">
            {/* 1. Executive Routing Verdict & Summary */}
            <div className="panel">
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="verdict-header">
                  <div>
                    <div className="meta-row">
                      {result.petition_code && (
                        <Badge variant="accent">
                          <span className="mono">{result.petition_code}</span>
                        </Badge>
                      )}
                      <span className="mono">{analysis.model_used}</span>
                      <span>·</span>
                      <span className="mono">{analysis.latency_ms} ms</span>
                    </div>
                    <h2 className="verdict-dept">{analysis.department}</h2>
                    <div className="meta-row">
                      <span>
                        Routing Confidence:{" "}
                        <strong className="mono" style={{ color: "var(--ink-primary)" }}>
                          {formatPercent(analysis.department_confidence)}
                        </strong>
                      </span>
                      {analysis.location_evidence?.has_evidence && (
                        <>
                          <span>·</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <MapPin size={12} />
                            {[
                              analysis.location_evidence.locality,
                              analysis.location_evidence.ward,
                              analysis.location_evidence.district,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <UrgencyBadge urgency={analysis.urgency} score={analysis.risk_score} />
                    {result.petition_code && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onOpenWorkspace(result.petition_code)}
                      >
                        Open in Workspace <ArrowUpRight size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => onSendToLab({ text, location })}
                    >
                      <GitCompare size={13} />
                      Test in XAI Lab
                    </button>
                  </div>
                </div>

                {/* Executive Summary */}
                <div
                  style={{
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-md)",
                    padding: "12px 14px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span className="section-label" style={{ margin: 0 }}>
                      Officer Summary
                    </span>
                    <Badge variant="neutral">
                      <span className="mono">{analysis.summary?.source || "extractive"}</span>
                    </Badge>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-primary)", lineHeight: 1.55 }}>
                    {analysis.summary?.summary}
                  </p>
                </div>

                {/* Top Department Probabilities */}
                <div>
                  <p className="section-label">Department Probability Distribution</p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                    {Object.entries(analysis.department_probabilities || {})
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 4)
                      .map(([dept, prob], i) => (
                        <div key={dept} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                            <span style={{ fontWeight: i === 0 ? 600 : 400, color: i === 0 ? "var(--ink-primary)" : "var(--ink-secondary)" }}>
                              {dept}
                            </span>
                            <span className="mono">{formatPercent(prob)}</span>
                          </div>
                          <MeterBar
                            value={prob * 100}
                            color={i === 0 ? "var(--accent-primary)" : "var(--border-strong)"}
                            height={5}
                          />
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Contextual Urgency & Negation/Emotion Filtering */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <ShieldAlert size={16} />
                  6-Dimension Risk Assessment
                </h3>
                <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  Composite Risk Score: {analysis.risk_score}/100
                </span>
              </div>
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="dim-grid">
                  {Object.entries(urgencyBreakdown?.dimension_scores || {}).map(([dim, val]) => (
                    <div key={dim} className="dim-item">
                      <div className="dim-head">
                        <span style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                          {DIMENSION_LABELS[dim] || dim}
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {val}
                        </span>
                      </div>
                      <MeterBar
                        value={val}
                        max={40}
                        color={
                          val >= 30
                            ? "var(--status-critical-bar)"
                            : val >= 15
                            ? "var(--status-high-bar)"
                            : "var(--accent-primary)"
                        }
                      />
                    </div>
                  ))}
                </div>

                {/* Triggered / Negated / Emotional Cues */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {urgencyBreakdown?.triggered_factors?.length > 0 && (
                    <div>
                      <p className="section-label">Triggered Risk Evidence</p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {urgencyBreakdown.triggered_factors.map((f, idx) => (
                          <Badge key={idx} variant={f.weight >= 30 ? "critical" : "high"}>
                            <span>{f.label}</span>
                            <span className="mono">
                              +{f.weight} (“{f.phrase}”)
                            </span>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {urgencyBreakdown?.negated_factors?.length > 0 && (
                    <div>
                      <p className="section-label">Negated Phrases Cancelled</p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {urgencyBreakdown.negated_factors.map((nf, idx) => (
                          <Badge key={idx} variant="low">
                            <CheckCircle2 size={12} />
                            <span>
                              Negated: “{typeof nf === "string" ? nf : nf.phrase || nf.label}”
                            </span>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {urgencyBreakdown?.emotional_cues?.length > 0 && (
                    <div>
                      <p className="section-label">Hyperbolic / Emotional Cues Filtered (Zero Weight)</p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {urgencyBreakdown.emotional_cues.map((cue, idx) => (
                          <Badge key={idx} variant="neutral">
                            Filtered: “{cue}”
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Explainability (Perturbation + On-Demand LIME) */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Sparkles size={16} />
                  Model Explainability
                </h3>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={handleRunLime}
                  disabled={limeLoading}
                >
                  {limeLoading ? "Running LIME..." : limeData ? "Re-run LIME" : "Explain Prediction (LIME)"}
                </button>
              </div>
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {limeData?.lime?.features?.length > 0 ? (
                  <div>
                    <p className="section-label">
                      LIME Token Attribution ({limeData.lime.num_samples} perturbations)
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {limeData.lime.features.map((feat, idx) => {
                        const isPos = feat.weight >= 0;
                        const maxAbs = Math.max(
                          ...limeData.lime.features.map((x) => Math.abs(x.weight)),
                          0.05
                        );
                        const pct = Math.min(100, (Math.abs(feat.weight) / maxAbs) * 100);
                        return (
                          <div key={`${feat.token}-${idx}`} className="lime-row">
                            <span
                              className="mono"
                              style={{
                                fontWeight: 600,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                              title={feat.token}
                            >
                              {feat.token}
                            </span>
                            <div className="lime-bar-track">
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: "100%",
                                  borderRadius: 999,
                                  background: isPos
                                    ? "var(--status-low-bar)"
                                    : "var(--status-critical-bar)",
                                }}
                              />
                            </div>
                            <span
                              className="mono"
                              style={{
                                textAlign: "right",
                                color: isPos ? "var(--status-low-ink)" : "var(--status-critical-ink)",
                                fontWeight: 600,
                              }}
                            >
                              {isPos ? "+" : ""}
                              {feat.weight.toFixed(3)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                    Click <strong>Explain Prediction (LIME)</strong> for token-level local perturbations, or review the intrinsic phrase drivers below.
                  </div>
                )}

                {analysis.explainability?.perturbation_drivers?.length > 0 && (
                  <div>
                    <p className="section-label">Ablation Sensitivity (Confidence Drop When Removed)</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {analysis.explainability.perturbation_drivers.map((d) => (
                        <Badge key={d.token} variant="neutral">
                          <span className="mono">{d.token}</span>
                          <span className="mono" style={{ color: "var(--status-critical-ink)" }}>
                            −{(d.confidence_drop * 100).toFixed(1)}%
                          </span>
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 4. Context-Aware Duplicate Intelligence */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Copy size={16} />
                  Context-Aware Duplicate Intelligence (Top 5)
                </h3>
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  E5 Semantic + Ward + Temporal Calibration
                </span>
              </div>
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(analysis.duplicates || []).map((dup) => {
                  const decision = dupDecisions[dup.petition_id];
                  const isExpanded = !!expandedDup[dup.petition_id];
                  return (
                    <div key={dup.petition_id} className="dup-card">
                      <div className="dup-card-top">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                            {dup.petition_id}
                          </span>
                          <Badge variant={dupCategoryBadge(dup.classification)}>
                            {dup.classification}
                          </Badge>
                          <Badge variant="neutral">
                            rec: <span className="mono">{dup.recommendation}</span>
                          </Badge>
                        </div>

                        <div className="mono" style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                          Sim {formatPercent(dup.semantic_similarity)} · Ctx {formatPercent(dup.context_score)}
                        </div>
                      </div>

                      <div style={{ fontSize: 13, color: "var(--ink-primary)", lineHeight: 1.5 }}>
                        {isExpanded ? dup.original_petition : dup.text_snippet}
                      </div>

                      <div style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                        {dup.explanation}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          paddingTop: 4,
                        }}
                      >
                        <div className="meta-row">
                          <span>{dup.location || "No location"}</span>
                          <span>·</span>
                          <span>Prior: {dup.previous_status}</span>
                          {dup.days_apart !== null && dup.days_apart !== undefined && (
                            <>
                              <span>·</span>
                              <span>{dup.days_apart}d apart</span>
                            </>
                          )}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() =>
                              setExpandedDup((p) => ({ ...p, [dup.petition_id]: !p[dup.petition_id] }))
                            }
                          >
                            {isExpanded ? "Collapse" : "Full Text"}
                          </button>

                          {result.petition_code && (
                            <>
                              <button
                                type="button"
                                className={`btn btn-sm ${decision === "confirmed" ? "btn-primary" : ""}`}
                                onClick={() => handleDuplicateDecision(dup.petition_id, "confirmed")}
                              >
                                <CheckCircle2 size={13} />
                                {decision === "confirmed" ? "Confirmed" : "Confirm"}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={
                                  decision === "rejected"
                                    ? {
                                        borderColor: "var(--status-critical-border)",
                                        background: "var(--status-critical-bg)",
                                        color: "var(--status-critical-ink)",
                                      }
                                    : undefined
                                }
                                onClick={() => handleDuplicateDecision(dup.petition_id, "rejected")}
                              >
                                <XCircle size={13} />
                                {decision === "rejected" ? "Rejected" : "Reject"}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Counterfactual Probes */}
            {analysis.counterfactuals?.length > 0 && (
              <div className="panel">
                <div className="panel-header">
                  <h3 className="panel-title">
                    <AlertTriangle size={16} />
                    Automated Counterfactual Checks
                  </h3>
                </div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {analysis.counterfactuals.map((cf, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        padding: "10px 12px",
                        borderRadius: "var(--radius-md)",
                        background: "var(--bg-canvas)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{cf.intervention}</span>
                      <span className="mono" style={{ color: "var(--ink-secondary)" }}>
                        {cf.original} →{" "}
                        <strong style={{ color: cf.changed ? "var(--accent-ink)" : "var(--ink-primary)" }}>
                          {cf.counterfactual}
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
