import React, { useEffect, useState } from "react";
import { Activity, BarChart3, CheckCircle2, Globe2 } from "lucide-react";
import { api } from "../api/client";
import { Badge, EmptyState, MeterBar, formatPercent } from "../components/ui";

const SHORT_DEPT_LABELS = {
  Electricity: "Elec",
  "Police and Public Safety": "Police",
  "Public Health": "Health",
  "Public Transport": "Transp",
  "Revenue and Land Records": "Revenue",
  "Roads and Infrastructure": "Roads",
  Sanitation: "Sanit",
  "Water Supply": "Water",
};

function ConfusionMatrix({ title, labels = [], matrix = [] }) {
  const maxVal = Math.max(...matrix.flat(), 1);
  return (
    <div className="panel">
      <div className="panel-header">
        <h3 className="panel-title">{title}</h3>
        <span style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>Rows: True · Cols: Pred</span>
      </div>
      <div style={{ overflowX: "auto", padding: 16 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead>
            <tr>
              <th style={{ padding: "6px 8px", textAlign: "left", color: "var(--ink-muted)" }}>True \ Pred</th>
              {labels.map((l) => (
                <th
                  key={l}
                  style={{
                    padding: "6px 6px",
                    textAlign: "center",
                    fontWeight: 600,
                    color: "var(--ink-secondary)",
                    whiteSpace: "nowrap",
                  }}
                  title={l}
                >
                  {SHORT_DEPT_LABELS[l] || l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, rIdx) => (
              <tr key={labels[rIdx] || rIdx}>
                <td
                  style={{
                    padding: "6px 8px",
                    fontWeight: 600,
                    color: "var(--ink-primary)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {labels[rIdx]}
                </td>
                {row.map((val, cIdx) => {
                  const isDiag = rIdx === cIdx;
                  const intensity = val / maxVal;
                  const bg =
                    val === 0
                      ? "transparent"
                      : isDiag
                      ? `rgba(15, 76, 92, ${0.14 + intensity * 0.68})`
                      : `rgba(185, 28, 28, ${0.12 + intensity * 0.45})`;
                  const color = isDiag && intensity > 0.45 ? "#fff" : "var(--ink-primary)";
                  return (
                    <td
                      key={cIdx}
                      className="mono"
                      style={{
                        padding: "7px 6px",
                        textAlign: "center",
                        background: bg,
                        color,
                        border: "1px solid var(--border-subtle)",
                        fontWeight: val > 0 ? 600 : 400,
                      }}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ModelPerformance({ onNotify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getBenchmarks()
      .then((res) => setData(res))
      .catch((err) => onNotify(err.message || "Failed to load benchmarks", "error"))
      .finally(() => setLoading(false));
  }, [onNotify]);

  if (loading) {
    return (
      <div className="panel" style={{ padding: 32, color: "var(--ink-muted)" }}>
        Loading evaluation benchmarks...
      </div>
    );
  }

  if (!data?.benchmark) {
    return (
      <div className="panel">
        <EmptyState
          icon={BarChart3}
          title="Benchmark Report Unavailable"
          description="Run the backend evaluation pipeline to generate benchmark_report.json."
        />
      </div>
    );
  }

  const { benchmark, dataset_summary, duplicate_eval } = data;
  const models = Object.entries(benchmark.models || {});
  const perDept = Object.entries(benchmark.per_department_test || {});
  const langMetrics = Object.entries(benchmark.language_wise_test || {});

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Top Architecture & Model Selection Strip */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Activity size={16} />
            Model Selection & Evaluation Summary
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Badge variant="accent">
              Deployed: <span className="mono">{benchmark.selected_model}</span>
            </Badge>
            <Badge variant="neutral">
              Zero Incident Leakage: {benchmark.dataset?.zero_incident_leakage ? "Verified" : "No"}
            </Badge>
          </div>
        </div>

        <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="two-col-grid">
            {models.map(([key, m]) => {
              const isSelected = key === benchmark.selected_model;
              return (
                <div
                  key={key}
                  style={{
                    padding: 16,
                    borderRadius: "var(--radius-md)",
                    border: isSelected
                      ? "1.5px solid var(--accent-primary)"
                      : "1px solid var(--border-subtle)",
                    background: isSelected ? "var(--accent-soft)" : "var(--bg-canvas)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{m.name}</strong>
                    {isSelected && (
                      <Badge variant="accent">
                        <CheckCircle2 size={12} /> Deployed
                      </Badge>
                    )}
                  </div>
                  <div
                    className="mono"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, 1fr)",
                      gap: 8,
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <div style={{ color: "var(--ink-muted)", fontSize: 11 }}>Val F1</div>
                      <strong>{m.val_macro_f1.toFixed(4)}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--ink-muted)", fontSize: 11 }}>Test F1</div>
                      <strong>{m.test_macro_f1.toFixed(4)}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--ink-muted)", fontSize: 11 }}>Test Acc</div>
                      <strong>{formatPercent(m.test_accuracy)}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--ink-muted)", fontSize: 11 }}>Latency</div>
                      <strong>{m.avg_inference_ms} ms</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Duplicate Intelligence Lift */}
          {duplicate_eval?.semantic_only && duplicate_eval?.context_aware && (
            <div
              style={{
                padding: 16,
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-canvas)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <strong style={{ fontSize: 13.5 }}>
                  Context-Aware Duplicate Retrieval Lift (Held-Out Test Pairs)
                </strong>
                <span className="mono" style={{ fontSize: 12, color: "var(--accent-ink)", fontWeight: 700 }}>
                  Test F1: {duplicate_eval.semantic_only.test_f1.toFixed(4)} →{" "}
                  {duplicate_eval.context_aware.test_f1.toFixed(4)}
                </span>
              </div>
              <div className="two-col-grid">
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
                    <span>Semantic-Only Baseline (E5 Cosine)</span>
                    <span className="mono">{duplicate_eval.semantic_only.test_f1.toFixed(4)}</span>
                  </div>
                  <MeterBar
                    value={duplicate_eval.semantic_only.test_f1 * 100}
                    color="var(--ink-muted)"
                  />
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
                    <span>Context-Aware (E5 + Ward + Temporal)</span>
                    <span className="mono">{duplicate_eval.context_aware.test_f1.toFixed(4)}</span>
                  </div>
                  <MeterBar
                    value={duplicate_eval.context_aware.test_f1 * 100}
                    color="var(--accent-primary)"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Language-Wise & Dataset Breakdown */}
      <div className="two-col-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Globe2 size={16} />
              Language-Wise Test Accuracy
            </h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              Urgency Test Acc: {formatPercent(benchmark.urgency_eval?.test_accuracy)}
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--ink-muted)" }}>
                  <th style={{ padding: "10px 14px" }}>Language</th>
                  <th style={{ padding: "10px 14px" }}>Test n</th>
                  <th style={{ padding: "10px 14px" }}>Dept F1</th>
                  <th style={{ padding: "10px 14px" }}>Urgency Acc</th>
                </tr>
              </thead>
              <tbody>
                {langMetrics.map(([lang, stats]) => (
                  <tr key={lang} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td className="mono" style={{ padding: "10px 14px", fontWeight: 700, textTransform: "uppercase" }}>
                      {lang}
                    </td>
                    <td className="mono" style={{ padding: "10px 14px" }}>{stats.count}</td>
                    <td className="mono" style={{ padding: "10px 14px" }}>{stats.dept_macro_f1.toFixed(4)}</td>
                    <td className="mono" style={{ padding: "10px 14px" }}>{formatPercent(stats.urgency_accuracy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Per-Department Test F1</h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              {dataset_summary?.total_petitions || 1000} petitions · {dataset_summary?.unique_incidents || 466} incidents
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--ink-muted)" }}>
                  <th style={{ padding: "10px 14px" }}>Department</th>
                  <th style={{ padding: "10px 14px" }}>Precision</th>
                  <th style={{ padding: "10px 14px" }}>Recall</th>
                  <th style={{ padding: "10px 14px" }}>F1</th>
                </tr>
              </thead>
              <tbody>
                {perDept.map(([dept, m]) => (
                  <tr key={dept} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "9px 14px", fontWeight: 500 }}>{dept}</td>
                    <td className="mono" style={{ padding: "9px 14px" }}>{m.precision.toFixed(3)}</td>
                    <td className="mono" style={{ padding: "9px 14px" }}>{m.recall.toFixed(3)}</td>
                    <td className="mono" style={{ padding: "9px 14px", fontWeight: 700 }}>{m.f1.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Confusion Matrices */}
      <div className="two-col-grid">
        <ConfusionMatrix
          title="Department Confusion Matrix (Test)"
          labels={benchmark.confusion_matrix_dept?.labels}
          matrix={benchmark.confusion_matrix_dept?.matrix}
        />
        <ConfusionMatrix
          title="Urgency Confusion Matrix (Test)"
          labels={benchmark.confusion_matrix_urgency?.labels}
          matrix={benchmark.confusion_matrix_urgency?.matrix}
        />
      </div>

      {/* Failure Cases */}
      {benchmark.failure_cases?.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Held-Out Test Failure Case Audit</h3>
            <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              Showing {benchmark.failure_cases.length} misclassified samples
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--ink-muted)" }}>
                  <th style={{ padding: "10px 14px" }}>ID</th>
                  <th style={{ padding: "10px 14px" }}>Lang</th>
                  <th style={{ padding: "10px 14px" }}>Excerpt</th>
                  <th style={{ padding: "10px 14px" }}>True → Pred</th>
                </tr>
              </thead>
              <tbody>
                {benchmark.failure_cases.map((fc) => (
                  <tr key={fc.petition_id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td className="mono" style={{ padding: "10px 14px", fontWeight: 600 }}>
                      {fc.petition_id}
                    </td>
                    <td className="mono" style={{ padding: "10px 14px", textTransform: "uppercase" }}>
                      {fc.language}
                    </td>
                    <td style={{ padding: "10px 14px", color: "var(--ink-secondary)", maxWidth: 420 }}>
                      {fc.text}
                    </td>
                    <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                      <Badge variant={fc.error_type === "department" ? "critical" : "high"}>
                        {fc.error_type === "department"
                          ? `${fc.true_department} → ${fc.pred_department}`
                          : `${fc.true_urgency} → ${fc.pred_urgency}`}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
