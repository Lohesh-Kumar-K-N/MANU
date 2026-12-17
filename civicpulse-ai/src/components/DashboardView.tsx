import React from 'react';
import {
  Mail,
  ArrowRight,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Send,
} from 'lucide-react';
import {
  CIVIC_DEPARTMENTS,
  ComplaintDoc,
  GmailConnectionDoc,
  IncidentDoc,
  NavView,
  RoutingLogDoc,
} from '../types';

interface DashboardViewProps {
  complaints: ComplaintDoc[];
  incidents: IncidentDoc[];
  routingLogs: RoutingLogDoc[];
  gmailConnection: GmailConnectionDoc | null;
  onNavigate: (view: NavView) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  complaints,
  incidents,
  routingLogs,
  gmailConnection,
  onNavigate,
}) => {
  const grievanceComplaints = complaints.filter((c) => c.department !== 'Not a Grievance');
  const unreviewedCount = grievanceComplaints.filter((c) => c.reviewStatus === 'unreviewed').length;
  const highCriticalCount = grievanceComplaints.filter(
    (c) => c.urgency === 'High' || c.urgency === 'Critical'
  ).length;
  const proposedIncidents = incidents.filter((i) => i.reviewStatus === 'proposed').length;
  const confirmedIncidents = incidents.filter((i) => i.reviewStatus === 'confirmed').length;

  const deptCounts = CIVIC_DEPARTMENTS.map((dept) => ({
    dept,
    count: grievanceComplaints.filter((c) => c.department === dept).length,
  }));
  const maxDeptCount = Math.max(1, ...deptCounts.map((d) => d.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Operational Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live metrics computed directly from your isolated Firestore grievance records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('gmail')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            {gmailConnection?.status === 'connected' ? 'Manage Gmail Sync' : 'Connect Gmail'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('incidents')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            Incident Intelligence
          </button>
        </div>
      </div>

      {/* KPI Grid (real database values only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Imported</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
            {complaints.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-num">
            {grievanceComplaints.length} grievances
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Unreviewed</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
            {unreviewedCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Awaiting officer review</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">High &amp; Critical</p>
          <p className="text-2xl font-semibold text-red-700 mt-1 font-mono-num">
            {highCriticalCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Priority escalation</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Proposed Incidents</p>
          <p className="text-2xl font-semibold text-amber-700 mt-1 font-mono-num">
            {proposedIncidents}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pending confirmation</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Confirmed Incidents</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1 font-mono-num">
            {confirmedIncidents}
          </p>
          <p className="text-xs text-slate-500 mt-1">Verified clusters</p>
        </div>
      </div>

      {complaints.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Mail className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            No citizen grievances imported yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Connect your Gmail account, synchronize incoming citizen emails, and run Gemini triage to populate your operational dashboard.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('gmail')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
            >
              Connect Gmail &amp; Sync Inbox
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Department Distribution */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Department Distribution
              </h2>
              <span className="text-xs text-slate-500 font-mono-num">
                {grievanceComplaints.length} classified
              </span>
            </div>

            <div className="space-y-3.5">
              {deptCounts.map(({ dept, count }) => {
                const pct = Math.round((count / maxDeptCount) * 100);
                return (
                  <div key={dept} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{dept}</span>
                      <span className="font-mono-num text-slate-600">{count}</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-800 rounded-full transition-all duration-300"
                        style={{ width: `${count === 0 ? 0 : Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Activity (Real logs & complaints) */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Recent Routing &amp; Triage Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('routing')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                View Routing Log
              </button>
            </div>

            {routingLogs.length === 0 && complaints.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No routing decisions or analyzed complaints recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {routingLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {log.decision === 'approved_sent' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : log.decision === 'approved_failed' ? (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      ) : (
                        <Send className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {log.subject}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {log.decision === 'approved_sent'
                            ? `Verified sent to ${log.destinationEmail}`
                            : log.decision === 'approved_failed'
                            ? `Delivery failed: ${log.errorMessage}`
                            : `Rejected routing to ${log.targetDepartment}`}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                {complaints.slice(0, Math.max(0, 5 - routingLogs.length)).map((c) => (
                  <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {c.subject}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.department} · {c.urgency} · {c.sender}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400 font-mono-num shrink-0">
                      {c.receivedAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
