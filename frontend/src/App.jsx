import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, FlaskConical, Inbox, Sparkles } from "lucide-react";
import { api } from "./api/client";
import PetitionTriage from "./views/PetitionTriage";
import GrievanceWorkspace from "./views/GrievanceWorkspace";
import ExplainabilityLab from "./views/ExplainabilityLab";
import ModelPerformance from "./views/ModelPerformance";

const TABS = [
  { id: "triage", label: "Petition Analysis", shortLabel: "Triage", icon: Sparkles },
  { id: "workspace", label: "Grievance Workspace", shortLabel: "Workspace", icon: Inbox },
  { id: "lab", label: "Explainability Lab", shortLabel: "XAI Lab", icon: FlaskConical },
  { id: "performance", label: "Model Performance", shortLabel: "Metrics", icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("triage");
  const [health, setHealth] = useState({ status: "loading", models_ready: false, departments: [] });
  const [workspaceCode, setWorkspaceCode] = useState(null);
  const [labSeed, setLabSeed] = useState(null);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  useEffect(() => {
    api
      .health()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: "offline", models_ready: false, departments: [] }));
  }, []);

  const handleOpenWorkspace = (code = null) => {
    setWorkspaceCode(code);
    setActiveTab("workspace");
  };

  const handleSendToLab = (payload) => {
    setLabSeed({ ...payload, _ts: Date.now() });
    setActiveTab("lab");
  };

  const statusDotClass =
    health.status === "ok" && health.models_ready
      ? "status-dot"
      : health.status === "loading"
      ? "status-dot is-loading"
      : "status-dot is-offline";

  const statusLabel =
    health.status === "ok" && health.models_ready
      ? "Engine Ready"
      : health.status === "loading"
      ? "Connecting..."
      : "Backend Offline";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              ம
            </div>
            <div className="brand-text">
              <div className="brand-title">
                <span>MANU</span>
                <span className="brand-tamil">மனு</span>
              </div>
              <span className="brand-subtitle">Explainable Multilingual Petition Triage</span>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Primary navigation">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`nav-tab ${isActive ? "is-active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="header-status">
            <div className="status-pill" title="FastAPI ML Backend Status">
              <span className={statusDotClass} />
              <span>{statusLabel}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        {activeTab === "triage" && (
          <PetitionTriage
            onNotify={notify}
            onOpenWorkspace={handleOpenWorkspace}
            onSendToLab={handleSendToLab}
          />
        )}
        {activeTab === "workspace" && (
          <GrievanceWorkspace
            departments={health.departments || []}
            initialCode={workspaceCode}
            onNotify={notify}
          />
        )}
        {activeTab === "lab" && <ExplainabilityLab seedPayload={labSeed} onNotify={notify} />}
        {activeTab === "performance" && <ModelPerformance onNotify={notify} />}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`mobile-nav-btn ${isActive ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type === "error" ? "is-error" : ""}`}>
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
