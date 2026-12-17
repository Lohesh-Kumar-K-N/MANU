import React, { useMemo, useState } from 'react';
import {
  Search,
  Cpu,
  AlertCircle,
  CheckCircle2,
  X,
  Info,
} from 'lucide-react';
import {
  CIVIC_DEPARTMENTS,
  ComplaintDoc,
  OfficerSettingsDoc,
  URGENCY_LEVELS,
} from '../types';
import { analyzeComplaintsApi } from '../services/apiClient';
import { saveComplaintAnalysisResult } from '../services/firestoreService';

interface ComplaintInboxViewProps {
  complaints: ComplaintDoc[];
  settings: OfficerSettingsDoc | null;
  onDataChanged: () => Promise<void>;
}

export const ComplaintInboxView: React.FC<ComplaintInboxViewProps> = ({
  complaints,
  settings,
  onDataChanged,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingOrFailed = useMemo(
    () =>
      complaints.filter(
        (c) => c.processingStatus === 'synced' || c.processingStatus === 'error'
      ),
    [complaints]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (deptFilter !== 'all' && c.department !== deptFilter) return false;
      if (urgencyFilter !== 'all' && c.urgency !== urgencyFilter) return false;
      if (statusFilter === 'pending' && c.processingStatus !== 'synced') return false;
      if (statusFilter === 'analyzed' && c.processingStatus !== 'analyzed') return false;
      if (statusFilter === 'irrelevant' && c.processingStatus !== 'irrelevant') return false;
      if (statusFilter === 'unreviewed' && c.reviewStatus !== 'unreviewed') return false;

      if (!q) return true;
      return (
        c.subject.toLowerCase().includes(q) ||
        c.sender.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.bodyText.toLowerCase().includes(q)
      );
    });
  }, [complaints, searchQuery, deptFilter, urgencyFilter, statusFilter]);

  const selected = useMemo(
    () => complaints.find((c) => c.id === selectedId) || null,
    [complaints, selectedId]
  );

  const runAnalysis = async (itemsToAnalyze: ComplaintDoc[]) => {
    if (!itemsToAnalyze.length) return;
    setAnalyzing(true);
    setError(null);
    setNotice(null);

    try {
      const batch = itemsToAnalyze.slice(0, 15);
      const res = await analyzeComplaintsApi({
        complaints: batch.map((c) => ({
          id: c.id,
          subject: c.subject,
          sender: c.sender,
          bodyText: c.bodyText,
          receivedAt: c.receivedAt,
        })),
        aiModel: settings?.aiModel || 'gemini-3.5-flash-lite',
        embeddingModel: settings?.embeddingModel || 'gemini-embedding-2',
      });

      let successCount = 0;
      let errCount = 0;

      for (const item of res.results) {
        if (item.status === 'error' || !item.analysis) {
          errCount += 1;
          await saveComplaintAnalysisResult(item.id, {
            isGrievance: true,
            relevanceReason: '',
            summary: '',
            department: 'Pending',
            urgency: 'Unknown',
            urgencyReason: '',
            classificationReason: '',
            location: 'Unknown',
            supportingDetails: [],
            confidence: 0,
            embeddingDimensions: 0,
            embeddingVector: [],
            processingStatus: 'error',
            aiProvider: 'Google Gemini API',
            aiModelUsed: settings?.aiModel || 'gemini-3.5-flash-lite',
            errorMessage: item.errorMessage.slice(0, 480),
          });
        } else {
          successCount += 1;
          await saveComplaintAnalysisResult(item.id, {
            isGrievance: item.analysis.isGrievance,
            relevanceReason: item.analysis.relevanceReason,
            summary: item.analysis.summary,
            department: item.analysis.department as ComplaintDoc['department'],
            urgency: item.analysis.urgency as ComplaintDoc['urgency'],
            urgencyReason: item.analysis.urgencyReason,
            classificationReason: item.analysis.classificationReason,
            location: item.analysis.location || 'Unknown',
            supportingDetails: item.analysis.supportingDetails || [],
            confidence: item.analysis.confidence,
            embeddingDimensions: item.embeddingDimensions || 0,
            embeddingVector: item.embeddingVector || [],
            processingStatus: item.status,
            aiProvider: item.analysis.aiProvider,
            aiModelUsed: item.analysis.aiModelUsed,
            errorMessage: '',
          });
        }
      }

      await onDataChanged();
      setNotice(
        `Processed ${successCount} message(s) via ${settings?.aiModel || 'gemini-3.5-flash-lite'} + ${settings?.embeddingModel || 'gemini-embedding-2'}${
          errCount > 0 ? ` (${errCount} failed — inspect row error details)` : ''
        }.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Complaint Inbox</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Synchronized mailbox messages isolated to your account. Inspect original text and AI triage evidence.
          </p>
        </div>

        <button
          type="button"
          disabled={analyzing || pendingOrFailed.length === 0}
          onClick={() => void runAnalysis(pendingOrFailed)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Cpu className={`w-3.5 h-3.5 ${analyzing ? 'animate-pulse' : ''}`} />
          {analyzing
            ? 'Analyzing with Gemini...'
            : `Analyze Pending (${pendingOrFailed.length})`}
        </button>
      </div>

      {/* Explicit AI Provider Data Disclosure */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-800">External AI Provider Notice:</strong> Clicking Analyze sends email subject/body text server-side to{' '}
          <strong className="text-slate-800">Google Gemini API</strong> ({settings?.aiModel || 'gemini-3.5-flash-lite'} &amp; {settings?.embeddingModel || 'gemini-embedding-2'}) with{' '}
          <code className="font-mono-num bg-slate-100 px-1 rounded">store: false</code> (not retained server-side).
        </span>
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

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search subject, sender, location..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        >
          <option value="all">All Departments</option>
          {CIVIC_DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
          <option value="Not a Grievance">Not a Grievance</option>
          <option value="Pending">Pending Analysis</option>
        </select>

        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        >
          <option value="all">All Urgency Levels</option>
          {URGENCY_LEVELS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
          <option value="Unknown">Unknown</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending AI Analysis</option>
          <option value="analyzed">Analyzed Grievances</option>
          <option value="unreviewed">Unreviewed</option>
          <option value="irrelevant">Excluded (Non-Grievance)</option>
        </select>
      </div>

      {/* Main Split: Table + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selected ? 'xl:col-span-7' : 'xl:col-span-12'
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {complaints.length === 0
                ? 'No messages synced yet. Open Gmail Integration to synchronize emails.'
                : 'No messages match the current filters.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Subject &amp; Summary</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Urgency</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((c) => {
                    const isSelected = c.id === selectedId;
                    const urgencyClass =
                      c.urgency === 'Critical'
                        ? 'text-red-700 font-semibold'
                        : c.urgency === 'High'
                        ? 'text-amber-700 font-semibold'
                        : 'text-slate-700';

                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 max-w-xs">
                          <p className="font-medium text-slate-900 truncate">
                            {c.subject}
                          </p>
                          <p className="text-slate-500 truncate mt-0.5">
                            {c.summary || c.sender}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {c.department}
                        </td>
                        <td className={`py-3 px-4 whitespace-nowrap ${urgencyClass}`}>
                          {c.urgency}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {c.processingStatus} · {c.reviewStatus}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500 font-mono-num whitespace-nowrap">
                          {c.receivedAt.slice(0, 10)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Detail Inspector */}
        {selected && (
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  {selected.subject}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  From {selected.sender} · {new Date(selected.receivedAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close inspector"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selected.processingStatus === 'synced' || selected.processingStatus === 'error' ? (
              <div className="space-y-3">
                {selected.errorMessage && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    Analysis error: {selected.errorMessage}
                  </p>
                )}
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void runAnalysis([selected])}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Run AI Analysis on This Email
                </button>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-slate-500">AI Suggested Department</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {selected.department}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">AI Suggested Urgency</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {selected.urgency}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Extracted Location</p>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {selected.location || 'Unknown'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Confidence &amp; Embedding</p>
                    <p className="font-mono-num text-slate-900 mt-0.5">
                      {(selected.confidence * 100).toFixed(0)}% · {selected.embeddingDimensions} dims
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-slate-500 font-medium">Summary</p>
                  <p className="text-slate-800 mt-1 leading-relaxed">{selected.summary}</p>
                </div>

                <div>
                  <p className="text-slate-500 font-medium">Relevance &amp; Classification Reasoning</p>
                  <p className="text-slate-700 mt-1 leading-relaxed">
                    {selected.relevanceReason} {selected.classificationReason}
                  </p>
                </div>

                <div>
                  <p className="text-slate-500 font-medium">Urgency Reasoning</p>
                  <p className="text-slate-700 mt-1 leading-relaxed">{selected.urgencyReason}</p>
                </div>

                {selected.supportingDetails.length > 0 && (
                  <div>
                    <p className="text-slate-500 font-medium">Supporting Evidence</p>
                    <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-700">
                      {selected.supportingDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-slate-400 font-mono-num">
                  Model: {selected.aiModelUsed || 'Unknown'} · Message ID: {selected.gmailMessageId}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Original Citizen Email Body
              </p>
              <pre className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3.5 whitespace-pre-wrap font-sans max-h-64 overflow-y-auto leading-relaxed">
                {selected.bodyText}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
