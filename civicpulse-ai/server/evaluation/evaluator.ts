import { CivicAIProvider } from '../ai/provider.ts';
import { computeContextualSimilarity, ClusterableComplaint } from '../ai/clustering.ts';
import { SupportedAIModel, SupportedEmbeddingModel } from '../types.ts';
import { generateSyntheticDataset, SyntheticComplaintRecord } from './dataset.ts';

export interface EvaluationItemResult {
  id: string;
  subject: string;
  expectedDepartment: string;
  predictedDepartment: string;
  departmentMatch: boolean;
  expectedUrgency: string;
  predictedUrgency: string;
  urgencyMatch: boolean;
  expectedCluster: string | null;
  predictedClusterGroup: number | null;
  aiModelUsed: string;
}

export interface EvaluationBenchmarkResult {
  datasetSize: number;
  sampleEvaluated: number;
  modelUsed: string;
  embeddingModelUsed: string;
  similarityThreshold: number;
  departmentAccuracy: number;
  urgencyAccuracy: number;
  matchingPrecision: number;
  matchingRecall: number;
  groupingPurity: number;
  falseMatches: number;
  missedRelated: number;
  truePositivePairs: number;
  items: EvaluationItemResult[];
  notes: string;
}

/**
 * Selects a balanced, stratified sample from the 232-record synthetic dataset:
 * includes multi-report clusters across all 6 departments, unrelated singletons, and non-grievances.
 */
function selectStratifiedSample(
  dataset: SyntheticComplaintRecord[],
  sampleSize: number
): SyntheticComplaintRecord[] {
  const clustered = dataset.filter((r) => r.expectedIncidentClusterId !== null);
  const standalones = dataset.filter(
    (r) => r.expectedIsGrievance && r.expectedIncidentClusterId === null
  );
  const nonGrievances = dataset.filter((r) => !r.expectedIsGrievance);

  const selected: SyntheticComplaintRecord[] = [];
  const targetClusters = Math.max(2, Math.floor((sampleSize * 0.55) / 3));
  const seenClusters = new Set<string>();

  for (const r of clustered) {
    if (seenClusters.size >= targetClusters && !seenClusters.has(r.expectedIncidentClusterId!)) {
      continue;
    }
    seenClusters.add(r.expectedIncidentClusterId!);
    selected.push(r);
    if (selected.length >= Math.floor(sampleSize * 0.6)) break;
  }

  const ngCount = Math.max(2, Math.floor(sampleSize * 0.15));
  for (let i = 0; i < ngCount && i < nonGrievances.length && selected.length < sampleSize; i += 1) {
    selected.push(nonGrievances[i * 2] || nonGrievances[i]);
  }

  let idx = 0;
  while (selected.length < sampleSize && idx < standalones.length) {
    selected.push(standalones[idx]);
    idx += 3; // stride across different departments
  }

  return selected.slice(0, sampleSize);
}

export async function runRealSyntheticEvaluation(params: {
  provider: CivicAIProvider;
  aiModel: SupportedAIModel;
  embeddingModel: SupportedEmbeddingModel;
  similarityThreshold: number;
  sampleSize: number;
}): Promise<EvaluationBenchmarkResult> {
  const fullDataset = generateSyntheticDataset();
  const boundedSample = Math.max(8, Math.min(36, params.sampleSize || 18));
  const sample = selectStratifiedSample(fullDataset, boundedSample);

  const analyzedList: Array<{
    record: SyntheticComplaintRecord;
    predictedDepartment: string;
    predictedUrgency: string;
    aiModelUsed: string;
    clusterInput: ClusterableComplaint | null;
  }> = [];

  for (const rec of sample) {
    const analysis = await params.provider.analyzeComplaint(
      {
        id: rec.id,
        subject: rec.subject,
        sender: rec.sender,
        bodyText: rec.bodyText,
        receivedAt: rec.receivedAt,
      },
      params.aiModel
    );

    let vector: number[] = [];
    if (analysis.isGrievance) {
      const embText = `${rec.subject}\n${analysis.summary}\nLocation: ${analysis.location}\nDepartment: ${analysis.department}`;
      const emb = await params.provider.embedText(embText, params.embeddingModel);
      vector = emb.vector;
    }

    analyzedList.push({
      record: rec,
      predictedDepartment: analysis.department,
      predictedUrgency: analysis.urgency,
      aiModelUsed: analysis.aiModelUsed,
      clusterInput: analysis.isGrievance
        ? {
            id: rec.id,
            subject: rec.subject,
            summary: analysis.summary,
            department: analysis.department,
            urgency: analysis.urgency,
            location: analysis.location,
            receivedAt: rec.receivedAt,
            embeddingVector: vector,
          }
        : null,
    });
  }

  // Pairwise semantic matching & connected-component grouping evaluation
  const grievanceItems = analyzedList.filter((a) => a.clusterInput !== null);
  let truePositives = 0;
  let falseMatches = 0;
  let missedRelated = 0;

  const adj = new Map<string, Set<string>>();
  for (const g of grievanceItems) adj.set(g.record.id, new Set());

  for (let i = 0; i < grievanceItems.length; i += 1) {
    for (let j = i + 1; j < grievanceItems.length; j += 1) {
      const a = grievanceItems[i];
      const b = grievanceItems[j];
      const sameGroundTruthCluster =
        a.record.expectedIncidentClusterId !== null &&
        a.record.expectedIncidentClusterId === b.record.expectedIncidentClusterId;

      const sim = computeContextualSimilarity(a.clusterInput!, b.clusterInput!);
      const predictedRelated = sim.adjusted >= params.similarityThreshold;

      if (predictedRelated) {
        adj.get(a.record.id)?.add(b.record.id);
        adj.get(b.record.id)?.add(a.record.id);
      }

      if (sameGroundTruthCluster && predictedRelated) truePositives += 1;
      else if (!sameGroundTruthCluster && predictedRelated) falseMatches += 1;
      else if (sameGroundTruthCluster && !predictedRelated) missedRelated += 1;
    }
  }

  // Also count missed pairs if a grievance in a shared cluster was misclassified as non-grievance
  for (let i = 0; i < analyzedList.length; i += 1) {
    for (let j = i + 1; j < analyzedList.length; j += 1) {
      const a = analyzedList[i];
      const b = analyzedList[j];
      if (a.clusterInput && b.clusterInput) continue;
      if (
        a.record.expectedIncidentClusterId !== null &&
        a.record.expectedIncidentClusterId === b.record.expectedIncidentClusterId
      ) {
        missedRelated += 1;
      }
    }
  }

  // Connected components for cluster purity
  const visited = new Set<string>();
  const predictedGroupMap = new Map<string, number>();
  let groupNumber = 0;
  let totalGroupedCorrect = 0;
  let totalGroupedItems = 0;

  for (const g of grievanceItems) {
    const id = g.record.id;
    if (visited.has(id)) continue;
    const queue = [id];
    const compIds: string[] = [];
    visited.add(id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      compIds.push(curr);
      for (const nxt of adj.get(curr) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    if (compIds.length >= 2) {
      groupNumber += 1;
      const clusterFreq = new Map<string, number>();
      for (const cid of compIds) {
        predictedGroupMap.set(cid, groupNumber);
        const rec = sample.find((s) => s.id === cid);
        const key = rec?.expectedIncidentClusterId || `SINGLETON_${cid}`;
        clusterFreq.set(key, (clusterFreq.get(key) || 0) + 1);
      }
      const maxMajority = Math.max(...clusterFreq.values());
      totalGroupedCorrect += maxMajority;
      totalGroupedItems += compIds.length;
    }
  }

  const deptCorrect = analyzedList.filter(
    (a) => a.predictedDepartment === a.record.expectedDepartment
  ).length;
  const urgencyGrievances = analyzedList.filter((a) => a.record.expectedIsGrievance);
  const urgencyCorrect = urgencyGrievances.filter(
    (a) => a.predictedUrgency === a.record.expectedUrgency
  ).length;

  const matchingPrecision =
    truePositives + falseMatches > 0
      ? Number((truePositives / (truePositives + falseMatches)).toFixed(4))
      : 1;
  const matchingRecall =
    truePositives + missedRelated > 0
      ? Number((truePositives / (truePositives + missedRelated)).toFixed(4))
      : 1;
  const groupingPurity =
    totalGroupedItems > 0 ? Number((totalGroupedCorrect / totalGroupedItems).toFixed(4)) : 1;

  const items: EvaluationItemResult[] = analyzedList.map((a) => ({
    id: a.record.id,
    subject: a.record.subject,
    expectedDepartment: a.record.expectedDepartment,
    predictedDepartment: a.predictedDepartment,
    departmentMatch: a.predictedDepartment === a.record.expectedDepartment,
    expectedUrgency: a.record.expectedUrgency,
    predictedUrgency: a.predictedUrgency,
    urgencyMatch: a.predictedUrgency === a.record.expectedUrgency,
    expectedCluster: a.record.expectedIncidentClusterId,
    predictedClusterGroup: predictedGroupMap.get(a.record.id) ?? null,
    aiModelUsed: a.aiModelUsed,
  }));

  return {
    datasetSize: fullDataset.length,
    sampleEvaluated: sample.length,
    modelUsed: analyzedList[0]?.aiModelUsed || params.aiModel,
    embeddingModelUsed: params.embeddingModel,
    similarityThreshold: params.similarityThreshold,
    departmentAccuracy: Number((deptCorrect / sample.length).toFixed(4)),
    urgencyAccuracy: urgencyGrievances.length
      ? Number((urgencyCorrect / urgencyGrievances.length).toFixed(4))
      : 0,
    matchingPrecision,
    matchingRecall,
    groupingPurity,
    falseMatches,
    missedRelated,
    truePositivePairs: truePositives,
    items,
    notes: `Measured live on ${sample.length} stratified synthetic records (${fullDataset.length} total in synthetic test suite) using ${params.aiModel} + ${params.embeddingModel} at threshold ${params.similarityThreshold}. Synthetic test performance does not guarantee real-world production accuracy.`,
  };
}
