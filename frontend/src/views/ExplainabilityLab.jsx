import React, { useEffect, useState } from "react";
import { ArrowRight, FlaskConical, GitCompare, Info } from "lucide-react";
import { api } from "../api/client";
import { Badge, EmptyState, UrgencyBadge, formatPercent } from "../components/ui";

const PRESETS = [
  {
    label: "Safety Hazard Escalation",
    location: "Adyar Ward 173",
    original: "The streetlight outside our school in Adyar Ward 173 is damaged.",
    modified:
      "The streetlight outside our school in Adyar Ward 173 is damaged and a live electrical wire is sparking on the wet road.",
  },
  {
    label: "Negation & Emotion Filtering",
    location: "T. Nagar Ward 136",
    original:
      "Requesting a routine water meter billing name correction in T. Nagar Ward 136.",
    modified:
      "URGENT PLEASE HELP IMMEDIATELY!! Requesting a routine water meter billing name correction in T. Nagar Ward 136. Note: there is no leak, no fire, and no danger to life.",
  },
  {
    label: "Vulnerable Population Impact",
    location: "Mylapore Ward 125",
    original: "Water supply has been irregular in Mylapore Ward 125 for 3 days.",
    modified:
      "Water supply has been cut off in Mylapore Ward 125 for 3 days, affecting senior citizens and infants in the street.",
  },
];

export default function ExplainabilityLab({ seedPayload = null, onNotify }) {
  const [originalText, setOriginalText] = useState(PRESETS[0].original);
  const [modifiedText, setModifiedText] = useState(PRESETS[0].modified);
  const [location, setLocation] = useState(PRESETS[0].location);
  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState(null);
  const [experiments, setExperiments] = useState([]);

  useEffect(() => {
    if (seedPayload?.text) {
      setOriginalText(seedPayload.text);
      setModifiedText(seedPayload.text);
      setLocation(seedPayload.location || "");
      setComparison(null);
    }
  }, [seedPayload]);

  useEffect(() => {
    api
      .getXaiExperiments()
      .then((res) => setExperiments(res?.experiments || []))
      .catch(() => {});
  }, []);

  const handleCompare = async (e) => {
    if (e) e.preventDefault();
    if (originalText.trim().length < 5 || modifiedText.trim().length < 5) {
      onNotify("Both original and modified texts need at least 5 characters.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await api.whatChanged({
        original_text: originalText.trim(),
        modified_text: modifiedText.trim(),
        location: location.trim() || null,
      });
      setComparison(res);
    } catch (err) {
      onNotify(err.message || "Comparison failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Interactive What Changed? Simulator */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <GitCompare size={16} />
              Interactive “What Changed?” Counterfactual Studio
            </h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setOriginalText(p.original);
                  setModifiedText(p.modified);
                  setLocation(p.location);
                  setComparison(null);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCompare} className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="two-col-grid">
            <div className="field">
              <label className="field-label" htmlFor="xai-orig">
                Original Petition (Baseline)
              </label>
              <textarea
                id="xai-orig"
                className="textarea"
                rows={4}
                value={originalText}
                onChange={(e) => setOriginalText(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="xai-mod">
                Modified Petition (Counterfactual)
              </label>
              <textarea
                id="xai-mod"
                className="textarea"
                rows={4}
                value={modifiedText}
                onChange={(e) => setModifiedText(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", justifyContent: "space-between" }}>
            <div className="field" style={{ minWidth: 240, flex: "0 1 320px" }}>
              <label className="field-label" htmlFor="xai-loc">
                Shared Location / Ward (optional)
              </label>
              <input
                id="xai-loc"
                className="input"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Adyar Ward 173"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <GitCompare size={15} />
              {loading ? "Running Side-by-Side Inference..." : "Compare Counterfactual"}
            </button>
          </div>
        </form>
      </div>

      {/* Comparison Result */}
      {comparison ? (
        <div className="panel reveal">
          <div className="panel-header">
            <h3 className="panel-title">Counterfactual Delta Report</h3>
            <span style={{ fontSize: 12, color: "var(--ink-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Info size={13} />
              {comparison.hypothetical_notice}
            </span>
          </div>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Word-Level Diff Ribbon */}
            <div>
              <p className="section-label">Word-Level Diff</p>
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--bg-canvas)",
                  border: "1px solid var(--border-subtle)",
                  lineHeight: 1.75,
                  fontSize: 13.5,
                }}
              >
                {(comparison.diff_tokens || []).map((tok, i) => {
                  if (tok.op === "added") {
                    return (
                      <mark
                        key={i}
                        style={{
                          background: "var(--status-low-bg)",
                          color: "var(--status-low-ink)",
                          border: "1px solid var(--status-low-border)",
                          padding: "1px 5px",
                          borderRadius: 4,
                          margin: "0 3px",
                          fontWeight: 600,
                        }}
                      >
                        + {tok.text}
                      </mark>
                    );
                  }
                  if (tok.op === "removed") {
                    return (
                      <del
                        key={i}
                        style={{
                          background: "var(--status-critical-bg)",
                          color: "var(--status-critical-ink)",
                          border: "1px solid var(--status-critical-border)",
                          padding: "1px 5px",
                          borderRadius: 4,
                          margin: "0 3px",
                        }}
                      >
                        {tok.text}
                      </del>
                    );
                  }
                  return <span key={i}> {tok.text} </span>;
                })}
              </div>
            </div>

            {/* Side-by-side Department & Urgency */}
            <div className="two-col-grid">
              <div
                style={{
                  padding: 14,
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-canvas)",
                }}
              >
                <p className="section-label">Department Routing Shift</p>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 14 }}>
                  <span>
                    <strong>{comparison.department_comparison.original}</strong>{" "}
                    <span className="mono" style={{ color: "var(--ink-muted)" }}>
                      ({formatPercent(comparison.department_comparison.original_confidence)})
                    </span>
                  </span>
                  <ArrowRight size={15} style={{ color: "var(--ink-muted)" }} />
                  <span>
                    <strong>{comparison.department_comparison.modified}</strong>{" "}
                    <span className="mono" style={{ color: "var(--ink-muted)" }}>
                      ({formatPercent(comparison.department_comparison.modified_confidence)})
                    </span>
                  </span>
                  <Badge variant={comparison.department_comparison.changed ? "high" : "neutral"}>
                    <span className="mono">
                      Δ {(comparison.department_comparison.confidence_delta * 100).toFixed(1)}%
                    </span>
                  </Badge>
                </div>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-canvas)",
                }}
              >
                <p className="section-label">Urgency & Risk Shift</p>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <UrgencyBadge
                    urgency={comparison.urgency_comparison.original}
                    score={comparison.urgency_comparison.original_risk_score}
                  />
                  <ArrowRight size={15} style={{ color: "var(--ink-muted)" }} />
                  <UrgencyBadge
                    urgency={comparison.urgency_comparison.modified}
                    score={comparison.urgency_comparison.modified_risk_score}
                  />
                  <Badge variant={comparison.urgency_comparison.changed ? "critical" : "neutral"}>
                    <span className="mono">
                      {comparison.urgency_comparison.risk_score_delta >= 0 ? "+" : ""}
                      {comparison.urgency_comparison.risk_score_delta} pts
                    </span>
                  </Badge>
                </div>
              </div>
            </div>

            {comparison.summary_of_changes && (
              <div style={{ fontSize: 13.5, color: "var(--ink-secondary)", lineHeight: 1.55 }}>
                {comparison.summary_of_changes}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="panel">
          <EmptyState
            icon={GitCompare}
            title="Run a Counterfactual Comparison"
            description="Edit either petition above or pick a preset scenario, then click Compare Counterfactual to inspect live word-level diffs and prediction shifts."
          />
        </div>
      )}

      {/* Precomputed Sensitivity Experiments */}
      {experiments.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <FlaskConical size={16} />
              Systematic Sensitivity Experiments
            </h3>
            <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              Controlled perturbation suite
            </span>
          </div>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {experiments.map((exp) => (
              <div
                key={exp.name}
                style={{
                  padding: 14,
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-canvas)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>{exp.name}</strong>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <UrgencyBadge
                      urgency={exp.urgency_comparison?.original}
                      score={exp.urgency_comparison?.original_risk_score}
                    />
                    <ArrowRight size={13} />
                    <UrgencyBadge
                      urgency={exp.urgency_comparison?.modified}
                      score={exp.urgency_comparison?.modified_risk_score}
                    />
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", lineHeight: 1.5 }}>
                  {exp.summary_of_changes}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
