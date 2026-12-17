import React, { useMemo, useState } from 'react';
import {
  Send,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  CIVIC_DEPARTMENTS,
  CivicDepartment,
  ComplaintDoc,
  IncidentDoc,
  OfficerSettingsDoc,
  RoutingLogDoc,
  URGENCY_LEVELS,
} from '../types';
import { getInMemoryGmailToken } from '../firebase';
import { sendApprovedGmailApi } from '../services/apiClient';
import {
  createRoutingLog,
  updateComplaintReview,
} from '../services/firestoreService';

interface ReviewRoutingViewProps {
  uid: string;
  officerEmail: string;
  complaints: ComplaintDoc[];
  incidents: IncidentDoc[];
  routingLogs: RoutingLogDoc[];
  settings: OfficerSettingsDoc | null;
  onDataChanged: () => Promise<void>;
}

export const ReviewRoutingView: React.FC<ReviewRoutingViewProps> = ({
  uid,
  officerEmail,
  complaints,
  incidents,
  routingLogs,
  settings,
  onDataChanged,
}) => {
  const queue = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.processingStatus === 'analyzed' &&
          c.isGrievance &&
          c.reviewStatus === 'unreviewed'
      ),
    [complaints]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => queue.find((c) => c.id === selectedId) || queue[0] || null,
    [queue, selectedId]
  );

  const linkedIncident = useMemo(
    () => incidents.find((i) => i.id === selected?.incidentId) || null,
    [incidents, selected]
  );

  const [overrideDept, setOverrideDept] = useState<CivicDepartment | ''>('');
  const [overrideUrgency, setOverrideUrgency] = useState<string>('');
  const [customSubject, setCustomSubject] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const effectiveDept = (overrideDept ||
    (selected?.department && CIVIC_DEPARTMENTS.includes(selected.department as CivicDepartment)
      ? selected.department
      : 'Water Supply')) as CivicDepartment;

  const effectiveUrgency = overrideUrgency || selected?.urgency || 'Medium';
  const configuredDestination = settings?.departmentEmails?.[effectiveDept]?.trim() || '';

  const draftSubject =
    customSubject ||
    (selected
      ? `[CivicPulse Escalation · ${effectiveUrgency}] ${selected.subject}`
      : '');

  const draftBody =
    customBody ||
    (selected
      ? [
          `Municipal Grievance Referral — ${effectiveDept}`,
          `Priority / Urgency: ${effectiveUrgency}${
            linkedIncident ? ` (${linkedIncident.priorityLevel}, ${linkedIncident.reportCount} related citizen reports)` : ''
          }`,
          `Extracted Location: ${selected.location || 'Unknown'}`,
          `Citizen Sender: ${selected.sender}`,
          `Received At: ${selected.receivedAt}`,
          '',
          'Summary:',
          selected.summary,
          '',
          'Classification & Urgency Reasoning:',
          `${selected.classificationReason} ${selected.urgencyReason}`,
          '',
          'Original Citizen Message:',
          selected.bodyText.slice(0, 1500),
          '',
          `Reviewed & Approved by Officer: ${officerEmail}`,
        ].join('\n')
      : '');

  const handleSelectComplaint = (c: ComplaintDoc) => {
    setSelectedId(c.id);
    setOverrideDept('');
    setOverrideUrgency('');
    setCustomSubject('');
    setCustomBody('');
    setError(null);
    setNotice(null);
  };

  const handleApproveAndForward = async () => {
    if (!selected) return;
    setShowConfirmModal(false);
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      if (!configuredDestination) {
        throw new Error(
          `No destination email configured for "${effectiveDept}". Configure department email addresses in Settings first.`
        );
      }
      if (!getInMemoryGmailToken()) {
        throw new Error(
          'Gmail OAuth token is not active in this session. Re-authorize Gmail in Gmail Integration before forwarding.'
        );
      }

      const sendResult = await sendApprovedGmailApi({
        to: configuredDestination,
        subject: draftSubject,
        bodyText: draftBody,
        approvedByOfficer: true,
      });

      await createRoutingLog(uid, {
        complaintId: selected.id,
        incidentId: selected.incidentId || '',
        targetDepartment: effectiveDept,
        destinationEmail: configuredDestination,
        subject: draftSubject.slice(0, 290),
        bodyPreview: draftBody.slice(0, 1800),
        decision: 'approved_sent',
        approvedByUid: uid,
        approvedByEmail: officerEmail,
        deliveryMessageId: sendResult.messageId,
        errorMessage: '',
      });

      await updateComplaintReview(selected.id, {
        reviewStatus: 'routed',
        department: effectiveDept,
        urgency: effectiveUrgency as ComplaintDoc['urgency'],
      });

      await onDataChanged();
      setCustomSubject('');
      setCustomBody('');
      setNotice(
        `Verified sent to ${configuredDestination} via Gmail API (Message ID: ${sendResult.messageId}).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      await createRoutingLog(uid, {
        complaintId: selected.id,
        incidentId: selected.incidentId || '',
        targetDepartment: effectiveDept,
        destinationEmail: configuredDestination || '(unconfigured)',
        subject: draftSubject.slice(0, 290),
        bodyPreview: draftBody.slice(0, 1800),
        decision: 'approved_failed',
        approvedByUid: uid,
        approvedByEmail: officerEmail,
        deliveryMessageId: '',
        errorMessage: msg.slice(0, 480),
      }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createRoutingLog(uid, {
        complaintId: selected.id,
        incidentId: selected.incidentId || '',
        targetDepartment: effectiveDept,
        destinationEmail: configuredDestination || '(none)',
        subject: draftSubject.slice(0, 290),
        bodyPreview: 'Officer rejected AI routing recommendation.',
        decision: 'rejected',
        approvedByUid: uid,
        approvedByEmail: officerEmail,
        deliveryMessageId: '',
        errorMessage: '',
      });

      await updateComplaintReview(selected.id, {
        reviewStatus: 'rejected',
        department: effectiveDept,
        urgency: effectiveUrgency as ComplaintDoc['urgency'],
      });

      await onDataChanged();
      setNotice('Routing recommendation rejected and recorded in audit log.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Human Review &amp; Department Routing
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          AI recommendations require explicit officer approval before any email is forwarded via Gmail.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Awaiting Officer Approval
            </span>
            <span className="text-xs text-slate-500 font-mono-num">{queue.length}</span>
          </div>

          {queue.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No unreviewed analyzed grievances in queue.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {queue.map((c) => {
                const active = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectComplaint(c)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {c.subject}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {c.department} · {c.urgency}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                      {c.receivedAt.slice(0, 10)} · {c.location}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Review & Approval Editor */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select an analyzed grievance on the left to review and approve routing.
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">
                  AI Recommendation · Model: {selected.aiModelUsed || 'Gemini'} · Confidence:{' '}
                  <span className="font-mono-num">{(selected.confidence * 100).toFixed(0)}%</span>
                </p>
                <h2 className="text-base font-semibold text-slate-900">
                  {selected.subject}
                </h2>
                <p className="text-xs text-slate-600">
                  From {selected.sender} · Location: {selected.location || 'Unknown'}
                </p>
              </div>

              {linkedIncident && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    Linked Incident Cluster: {linkedIncident.title} ({linkedIncident.reviewStatus})
                  </p>
                  <p className="text-slate-600 font-mono-num">
                    {linkedIncident.priorityBreakdown}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Department (Editable)
                  </label>
                  <select
                    value={effectiveDept}
                    onChange={(e) => setOverrideDept(e.target.value as CivicDepartment)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {CIVIC_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Urgency Override
                  </label>
                  <select
                    value={effectiveUrgency}
                    onChange={(e) => setOverrideUrgency(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {URGENCY_LEVELS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs space-y-1">
                <p className="font-medium text-slate-700">
                  Configured Destination Address for {effectiveDept}:
                </p>
                {configuredDestination ? (
                  <p className="font-mono-num font-semibold text-slate-900">
                    {configuredDestination}
                  </p>
                ) : (
                  <p className="text-red-700">
                    Not configured. Add the real destination address in Settings before forwarding.
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Forwarding Email Subject
                  </label>
                  <input
                    type="text"
                    value={draftSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Forwarding Email Body
                  </label>
                  <textarea
                    rows={7}
                    value={draftBody}
                    onChange={(e) => setCustomBody(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-sans leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={busy || !configuredDestination}
                  onClick={() => setShowConfirmModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Approve &amp; Forward via Gmail
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReject()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject Recommendation
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-600" />
            <span className="text-xs font-semibold text-slate-900">
              Verified Routing &amp; Forwarding Audit Log
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono-num">
            {routingLogs.length} record(s)
          </span>
        </div>

        {routingLogs.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No routing decisions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Decision</th>
                  <th className="py-2.5 px-4 font-medium">Department</th>
                  <th className="py-2.5 px-4 font-medium">Destination</th>
                  <th className="py-2.5 px-4 font-medium">Approved By</th>
                  <th className="py-2.5 px-4 font-medium">Verification / Gmail ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {routingLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-medium whitespace-nowrap">
                      {log.decision === 'approved_sent' ? (
                        <span className="text-emerald-700">Approved &amp; Verified Sent</span>
                      ) : log.decision === 'approved_failed' ? (
                        <span className="text-red-700">Approved (Delivery Failed)</span>
                      ) : (
                        <span className="text-slate-600">Rejected</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {log.targetDepartment}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-700">
                      {log.destinationEmail}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {log.approvedByEmail}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-500">
                      {log.deliveryMessageId
                        ? `Gmail ID: ${log.deliveryMessageId}`
                        : log.errorMessage || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mandatory Explicit Confirmation Modal before gmail.send */}
      {showConfirmModal && selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Confirm Grievance Forwarding
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will send a real email from your connected Gmail account to{' '}
              <strong className="text-slate-900 font-mono-num">
                {configuredDestination}
              </strong>{' '}
              for <strong className="text-slate-900">{effectiveDept}</strong>.
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <p className="font-medium truncate">{draftSubject}</p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleApproveAndForward()}
                className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                Confirm &amp; Send Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
