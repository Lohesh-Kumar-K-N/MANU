import React from "react";

export function urgencyVariant(urgency) {
  switch ((urgency || "").toLowerCase()) {
    case "critical":
      return "critical";
    case "high":
      return "high";
    case "medium":
      return "medium";
    case "low":
      return "low";
    default:
      return "neutral";
  }
}

export function statusVariant(status) {
  switch ((status || "").toLowerCase()) {
    case "resolved":
      return "low";
    case "in progress":
      return "medium";
    case "escalated":
      return "critical";
    case "open":
    default:
      return "neutral";
  }
}

export function Badge({ variant = "neutral", children, className = "" }) {
  return <span className={`badge badge-${variant} ${className}`}>{children}</span>;
}

export function UrgencyBadge({ urgency, score }) {
  const variant = urgencyVariant(urgency);
  return (
    <Badge variant={variant}>
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: "currentColor",
          display: "inline-block",
        }}
      />
      {urgency || "Unknown"}
      {score !== undefined && score !== null ? (
        <span className="mono" style={{ opacity: 0.85, marginLeft: 2 }}>
          · {score}
        </span>
      ) : null}
    </Badge>
  );
}

export function MeterBar({ value = 0, max = 100, color = "var(--accent-primary)", height = 7 }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div
      style={{
        width: "100%",
        height,
        borderRadius: 999,
        background: "var(--bg-subtle)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          borderRadius: 999,
          background: color,
          transition: "width 420ms var(--ease-out-expo)",
        }}
      />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div
      style={{
        padding: "48px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      {Icon ? (
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: "var(--bg-subtle)",
            color: "var(--ink-secondary)",
            display: "grid",
            placeItems: "center",
            marginBottom: 4,
          }}
        >
          <Icon size={20} strokeWidth={1.8} />
        </div>
      ) : null}
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-primary)" }}>{title}</div>
      {description ? (
        <div style={{ fontSize: 13, color: "var(--ink-muted)", maxWidth: 420, lineHeight: 1.5 }}>
          {description}
        </div>
      ) : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}

export function DossierSkeleton() {
  return (
    <div className="panel" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="skeleton" style={{ width: 180, height: 24 }} />
        <div className="skeleton" style={{ width: 96, height: 24, borderRadius: 999 }} />
      </div>
      <div className="skeleton" style={{ width: "100%", height: 68 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        <div className="skeleton" style={{ height: 56 }} />
        <div className="skeleton" style={{ height: 56 }} />
        <div className="skeleton" style={{ height: 56 }} />
      </div>
      <div className="skeleton" style={{ width: "100%", height: 140 }} />
    </div>
  );
}

export function formatPercent(val) {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return "—";
  return `${(Number(val) * 100).toFixed(1)}%`;
}

export function formatDateShort(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}
