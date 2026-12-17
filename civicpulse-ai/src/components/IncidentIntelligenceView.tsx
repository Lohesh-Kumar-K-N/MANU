import React, { useMemo, useState } from 'react';
import {
  Layers,
  CheckCircle2,
  XCircle,
  Split,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ComplaintDoc,
  IncidentDoc,
  OfficerSettingsDoc,
} from '../types';
import { clusterIncidentsApi } from '../services/apiClient';
import {
  dismissIncidentAndUnlink,
  saveProposedIncident,
  separateComplaintFromIncident,
  updateIncidentDecision,
} from '../services/firestoreService';

interface IncidentIntelligenceViewProps {
  uid: string;
  officerEmail: string;
  complaints: ComplaintDoc[];
  incidents: IncidentDoc[];
  settings: OfficerSettingsDoc | null;
  onDataChanged: () => Promise<void>;
}

export const IncidentIntelligenceView: React.FC<IncidentIntelligenceViewProps> = ({
  uid,
  officerEmail,
  complaints,
  incidents,
  settings,
  onDataChanged,
}) => {
  const [tab, setTab] = useState<'all' | 'proposed' | 'confirmed' | 'dismissed'>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const complaintById = useMemo(
    () => new Map(complaints.map((c) => [c.id, c])),
    [complaints]
  );

  // Complaints eligible for new clustering: analyzed, isGrievance, have embedding, and not already linked to an active incident
  const activeIncidentIds = useMemo(
    () => new Set(incidents.filter((i) => i.reviewStatus !== 'dismissed').map((i) => i.id)),
    [incidents]
  );

  const ungroupedAnalyzed = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.processingStatus === 'analyzed' &&
          c.isGrievance &&
          c.embeddingVector.length > 0 &&
          (!c.incidentId || !activeIncidentIds.has(c.incidentId))
      ),
    [complaints, activeIncidentIds]
  );

  const visibleIncidents = useMemo(() => {
    if (tab === 'all') return incidents.filter((i) => i.reviewStatus !== 'dismissed');
    return incidents.filter((i) => i.reviewStatus === tab);
  }, [incidents, tab]);

  const handleDetectIncidents = async () => {
    if (ungroupedAnalyzed.length < 2) {
      setError('At least 2 analyzed, ungrouped grievances with embeddings are required.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const res = await clusterIncidentsApi({
        complaints: ungroupedAnalyzed.map((c) => ({
          id: c.id,
          subject: c.subject,
          summary: c.summary,
          department: c.department,
          urgency: c.urgency,
          location: c.location,
          receivedAt: c.receivedAt,
          embeddingVector: c.embeddingVector,
        })),
        similarityThreshold: settings?.similarityThreshold ?? 0.78,
        aiModel: settings?.aiModel || 'gemini-3.5-flash-lite',
      });

      if (res.proposals.length === 0) {
        setNotice(
          `Evaluated ${ungroupedAnalyzed.length} grievances at similarity threshold ${settings?.similarityThreshold ?? 0.78}. No related multi-report incidents met the threshold.`
        );
      } else {
        for (const p of res.proposals) {
          await saveProposedIncident(uid, {
            title: p.title,
            combinedSummary: p.combinedSummary,
            department: p.department as IncidentDoc['department'],
            location: p.location,
            complaintIds: p.complaintIds,
            reportCount: p.reportCount,
            earliestDate: p.earliestDate,
            latestDate: p.latestDate,
            urgency: p.urgency,
            priorityLevel: p.priorityLevel,
            priorityScore: p.priorityScore,
            priorityBreakdown: p.priorityBreakdown,
            groupingEvidence: p.groupingEvidence,
            avgSimilarity: p.avgSimilarity,
          });
        }
        await onDataChanged();
        setNotice(
          `Proposed ${res.proposals.length} related civic incident(s) for officer verification.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (inc: IncidentDoc) => {
    setBusy(true);
    setError(null);
    try {
      await updateIncidentDecision(inc.id, {
        reviewStatus: 'confirmed',
        approvedDepartment: inc.department,
        approvedPriority: inc.priorityLevel,
        reviewedBy: officerEmail,
        reviewedAt: new Date().toISOString(),
      });
      await onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async (inc: IncidentDoc) => {
    setBusy(true);
    setError(null);
    try {
      await dismissIncidentAndUnlink(inc, officerEmail);
      await onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeparateComplaint = async (inc: IncidentDoc, complaintId: string) => {
    setBusy(true);
    setError(null);
    try {
      await separateComplaintFromIncident({
        incident: inc,
        complaintIdToRemove: complaintId,
      });
      await onDataChanged();
      setNotice('Complaint separated from incident group.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Collective Grievance Intelligence
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Semantic embedding clustering groups related citizen complaints into proposed civic incidents for human verification.
          </p>
        </div>

        <button
          type="button"
          disabled={busy || ungroupedAnalyzed.length < 2}
          onClick={handleDetectIncidents}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5" />
          {busy
            ? 'Clustering Reports...'
            : `Detect Related Incidents (${ungroupedAnalyzed.length} eligible)`}
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['all', 'Active (Proposed & Confirmed)'],
              ['proposed', 'Proposed'],
              ['confirmed', 'Confirmed'],
              ['dismissed', 'Dismissed'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 font-mono-num">
          Similarity threshold: {((settings?.similarityThreshold ?? 0.78) * 100).toFixed(0)}% ·{' '}
          {settings?.embeddingModel || 'gemini-embedding-2'}
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {visibleIncidents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900">
            No incidents in this view
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Analyze incoming citizen complaints in the Complaint Inbox, then run Detect Related Incidents to group overlapping reports.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleIncidents.map((inc) => {
            const isExpanded = expandedId === inc.id;
            const memberComplaints = inc.complaintIds
              .map((cid) => complaintById.get(cid))
              .filter((c): c is ComplaintDoc => Boolean(c));

            return (
              <div
                key={inc.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          inc.reviewStatus === 'confirmed'
                            ? 'text-emerald-700'
                            : inc.reviewStatus === 'dismissed'
                            ? 'text-slate-500'
                            : 'text-amber-700'
                        }`}
                      >
                        {inc.reviewStatus === 'confirmed'
                          ? 'Officer Confirmed'
                          : inc.reviewStatus === 'dismissed'
                          ? 'Dismissed'
                          : 'AI Proposed Group'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{inc.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{inc.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{inc.reportCount} reports</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {(inc.avgSimilarity * 100).toFixed(1)}% mean similarity
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-slate-900">
                      {inc.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {inc.reviewStatus === 'proposed' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirm(inc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm Incident
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDismiss(inc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Dismiss
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : inc.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {isExpanded ? (
                        <>
                          Hide Reports <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Inspect Reports ({memberComplaints.length}){' '}
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">
                  {inc.combinedSummary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                  <div className="space-y-1">
                    <p className="font-medium text-slate-500">
                      Explainable Priority ({inc.priorityLevel} ·{' '}
                      <span className="font-mono-num">{inc.priorityScore}/100</span>)
                    </p>
                    <p className="text-slate-700 font-mono-num leading-relaxed">
                      {inc.priorityBreakdown}
                    </p>
                    <p className="text-slate-500 font-mono-num">
                      Span: {inc.earliestDate.slice(0, 10)} to {inc.latestDate.slice(0, 10)} · Urgency: {inc.urgency}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="font-medium text-slate-500">
                      Evidence Supporting Semantic Grouping
                    </p>
                    <p className="text-slate-700 leading-relaxed">
                      {inc.groupingEvidence}
                    </p>
                    {inc.reviewedBy && (
                      <p className="text-slate-500">
                        Reviewed by {inc.reviewedBy} on{' '}
                        {new Date(inc.reviewedAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <p className="text-xs font-semibold text-slate-900">
                      Individual Citizen Reports in This Group
                    </p>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {memberComplaints.map((mc) => (
                        <div
                          key={mc.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="font-medium text-slate-900">{mc.subject}</p>
                            <p className="text-slate-500">
                              {mc.sender} · {mc.location} · {mc.urgency} ·{' '}
                              <span className="font-mono-num">
                                {mc.receivedAt.slice(0, 10)}
                              </span>
                            </p>
                            <p className="text-slate-700 leading-relaxed">
                              {mc.bodyText.slice(0, 280)}
                              {mc.bodyText.length > 280 ? '...' : ''}
                            </p>
                          </div>

                          {inc.reviewStatus !== 'dismissed' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSeparateComplaint(inc, mc.id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 shrink-0 whitespace-nowrap"
                            >
                              <Split className="w-3.5 h-3.5" />
                              Separate Report
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
