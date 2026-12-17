import React, { useEffect, useState } from 'react';
import {
  FlaskConical,
  Play,
  AlertCircle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  fetchSyntheticDatasetApi,
  runSyntheticEvaluationApi,
} from '../services/apiClient';
import { saveEvaluationRun } from '../services/firestoreService';
import { EvaluationRunDoc, OfficerSettingsDoc } from '../types';

interface EvaluationLabViewProps {
  uid: string;
  settings: OfficerSettingsDoc | null;
  evaluationRuns: EvaluationRunDoc[];
  onDataChanged: () => Promise<void>;
}

export const EvaluationLabView: React.FC<EvaluationLabViewProps> = ({
  uid,
  settings,
  evaluationRuns,
  onDataChanged,
}) => {
  const [datasetStats, setDatasetStats] = useState<{
    totalRecords: number;
    grievances: number;
    nonGrievances: number;
    sharedClusters: number;
    departmentsCovered: number;
    byDepartment: Record<string, number>;
    byUrgency: Record<string, number>;
  } | null>(null);
  const [datasetPreview, setDatasetPreview] = useState<
    Array<{
      id: string;
      isSyntheticTest: true;
      expectedDepartment: string;
      expectedUrgency: string;
      expectedLocation: string;
      expectedIncidentClusterId: string | null;
      subject: string;
      bodyText: string;
    }>
  >([]);
  const [sampleSize, setSampleSize] = useState(12);
  const [running, setRunning] = useState(false);
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<Awaited<
    ReturnType<typeof runSyntheticEvaluationApi>
  > | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingDataset(true);
      try {
        const res = await fetchSyntheticDatasetApi();
        if (!active) return;
        setDatasetStats(res.stats);
        setDatasetPreview(res.records);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoadingDataset(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRunEvaluation = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await runSyntheticEvaluationApi({
        aiModel: settings?.aiModel || 'gemini-3.5-flash-lite',
        embeddingModel: settings?.embeddingModel || 'gemini-embedding-2',
        similarityThreshold: settings?.similarityThreshold ?? 0.78,
        sampleSize,
      });
      setLatestResult(res);

      await saveEvaluationRun(uid, {
        datasetSize: res.datasetSize,
        sampleEvaluated: res.sampleEvaluated,
        modelUsed: res.modelUsed,
        embeddingModelUsed: res.embeddingModelUsed,
        similarityThreshold: res.similarityThreshold,
        departmentAccuracy: res.departmentAccuracy,
        urgencyAccuracy: res.urgencyAccuracy,
        matchingPrecision: res.matchingPrecision,
        matchingRecall: res.matchingRecall,
        groupingPurity: res.groupingPurity,
        falseMatches: res.falseMatches,
        missedRelated: res.missedRelated,
        notes: res.notes,
      });
      await onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Synthetic Dataset &amp; Evaluation Lab
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Run live classification and embedding clustering benchmarks against labeled synthetic test records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={sampleSize}
            onChange={(e) => setSampleSize(Number(e.target.value))}
            disabled={running}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value={12}>12 stratified records</option>
            <option value={18}>18 stratified records</option>
            <option value={24}>24 stratified records</option>
            <option value={36}>36 stratified records</option>
          </select>

          <button
            type="button"
            disabled={running || loadingDataset}
            onClick={() => void handleRunEvaluation()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running Live Benchmark...' : 'Run Measured Evaluation'}
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-900">Strict Separation Notice:</strong> All records below are explicitly labeled{' '}
          <code className="font-mono-num bg-slate-100 px-1 rounded">SYNTHETIC TEST DATA</code> and are never injected into your production Gmail Complaint Inbox. Metrics are computed strictly from live API outputs—never fabricated.
        </span>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset Overview */}
      {datasetStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Synthetic Records</p>
            <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
              {datasetStats.totalRecords}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Citizen Grievances</p>
            <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
              {datasetStats.grievances}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Shared Incident Clusters</p>
            <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
              {datasetStats.sharedClusters}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Non-Grievance Distractors</p>
            <p className="text-2xl font-semibold text-slate-900 mt-1 font-mono-num">
              {datasetStats.nonGrievances}
            </p>
          </div>
        </div>
      )}

      {/* Live Measured Evaluation Results */}
      {latestResult ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Measured Synthetic Benchmark Results
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-mono-num">
              {latestResult.modelUsed} · {latestResult.embeddingModelUsed} · threshold{' '}
              {latestResult.similarityThreshold}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Dept Accuracy</p>
              <p className="text-lg font-semibold text-slate-900 font-mono-num mt-0.5">
                {(latestResult.departmentAccuracy * 100).toFixed(1)}%
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Urgency Acc.</p>
              <p className="text-lg font-semibold text-slate-900 font-mono-num mt-0.5">
                {(latestResult.urgencyAccuracy * 100).toFixed(1)}%
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Match Precision</p>
              <p className="text-lg font-semibold text-slate-900 font-mono-num mt-0.5">
                {(latestResult.matchingPrecision * 100).toFixed(1)}%
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Match Recall</p>
              <p className="text-lg font-semibold text-slate-900 font-mono-num mt-0.5">
                {(latestResult.matchingRecall * 100).toFixed(1)}%
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Group Purity</p>
              <p className="text-lg font-semibold text-slate-900 font-mono-num mt-0.5">
                {(latestResult.groupingPurity * 100).toFixed(1)}%
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">False Matches</p>
              <p className="text-lg font-semibold text-red-700 font-mono-num mt-0.5">
                {latestResult.falseMatches}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Missed Related</p>
              <p className="text-lg font-semibold text-amber-700 font-mono-num mt-0.5">
                {latestResult.missedRelated}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">{latestResult.notes}</p>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-3 font-medium">Test ID</th>
                  <th className="py-2.5 px-3 font-medium">Subject</th>
                  <th className="py-2.5 px-3 font-medium">Expected vs Predicted Dept</th>
                  <th className="py-2.5 px-3 font-medium">Expected vs Predicted Urgency</th>
                  <th className="py-2.5 px-3 font-medium">Cluster</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {latestResult.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-3 font-mono-num text-slate-500 whitespace-nowrap">
                      {item.id}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900 max-w-xs truncate">
                      {item.subject}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={item.departmentMatch ? 'text-emerald-700' : 'text-red-700'}>
                        {item.expectedDepartment} → {item.predictedDepartment}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={item.urgencyMatch ? 'text-emerald-700' : 'text-amber-700'}>
                        {item.expectedUrgency} → {item.predictedUrgency}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {item.expectedCluster || 'Singleton'} / Group {item.predictedClusterGroup ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <FlaskConical className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900">
            No live evaluation executed in this session yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click Run Measured Evaluation above to execute live Gemini classification and embedding similarity clustering on the synthetic dataset and record actual metrics.
          </p>
        </div>
      )}

      {/* Historical Stored Evaluation Runs */}
      {evaluationRuns.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-xs font-semibold text-slate-900">
              Recorded Evaluation History (Firestore)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Sample</th>
                  <th className="py-2.5 px-4 font-medium">Models</th>
                  <th className="py-2.5 px-4 font-medium">Dept Acc</th>
                  <th className="py-2.5 px-4 font-medium">Urgency Acc</th>
                  <th className="py-2.5 px-4 font-medium">Precision / Recall</th>
                  <th className="py-2.5 px-4 font-medium">False / Missed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {evaluationRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2.5 px-4">{run.sampleEvaluated} / {run.datasetSize}</td>
                    <td className="py-2.5 px-4 font-sans text-slate-700">
                      {run.modelUsed} + {run.embeddingModelUsed}
                    </td>
                    <td className="py-2.5 px-4">{(run.departmentAccuracy * 100).toFixed(1)}%</td>
                    <td className="py-2.5 px-4">{(run.urgencyAccuracy * 100).toFixed(1)}%</td>
                    <td className="py-2.5 px-4">
                      {(run.matchingPrecision * 100).toFixed(1)}% / {(run.matchingRecall * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4">
                      {run.falseMatches} / {run.missedRelated}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sample Browser of the 232 Synthetic Test Records */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-900">
            Labeled Synthetic Test Records Preview (First 20 of {datasetPreview.length})
          </span>
          <span className="text-xs text-slate-500 font-mono-num">
            SYNTHETIC TEST DATA ONLY
          </span>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/40">
                <th className="py-2 px-4 font-medium">ID</th>
                <th className="py-2 px-4 font-medium">Subject</th>
                <th className="py-2 px-4 font-medium">Expected Dept</th>
                <th className="py-2 px-4 font-medium">Urgency</th>
                <th className="py-2 px-4 font-medium">Cluster Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datasetPreview.slice(0, 20).map((r) => (
                <tr key={r.id}>
                  <td className="py-2 px-4 font-mono-num text-slate-500 whitespace-nowrap">
                    {r.id}
                  </td>
                  <td className="py-2 px-4 text-slate-900">{r.subject}</td>
                  <td className="py-2 px-4 text-slate-700 whitespace-nowrap">
                    {r.expectedDepartment}
                  </td>
                  <td className="py-2 px-4 text-slate-700 whitespace-nowrap">
                    {r.expectedUrgency}
                  </td>
                  <td className="py-2 px-4 font-mono-num text-slate-500 whitespace-nowrap">
                    {r.expectedIncidentClusterId || 'Standalone'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
