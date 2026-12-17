/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GROUND_TRUTH_LABELS } from './fixtures.ts';
import type {
  ClassMetrics,
  ClassificationReport,
  ComplaintDepartment,
  ComplaintUrgency,
  FullEvaluationReport,
  GroundTruthLabels,
  IncidentGroupingReport,
  ModelPredictionRecord,
  RelevanceReport,
  SemanticMatchPair,
  SemanticMatchingReport,
  SemanticPairPrediction,
} from './types.ts';
import { COMPLAINT_DEPARTMENTS, COMPLAINT_URGENCY_LEVELS } from './types.ts';

function safeDivide(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function computeF1(precision: number, recall: number): number {
  return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
}

/**
 * Evaluates binary grievance relevance filtering (`Complaint.isGrievance`),
 * measuring both overall accuracy/F1 and false-positive rate on non-grievance distractors.
 */
export function evaluateGrievanceRelevance(
  predictions: readonly ModelPredictionRecord[],
  groundTruth: GroundTruthLabels = GROUND_TRUTH_LABELS,
): RelevanceReport {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let grievanceCount = 0;
  let nonGrievanceCount = 0;

  for (const pred of predictions) {
    const gt = groundTruth.byEmailId[pred.emailId];
    if (!gt) {
      throw new Error(`Unknown emailId in predictions: ${pred.emailId}`);
    }

    const expectedIsGrievance = gt.expectedIsGrievance;
    const predictedIsGrievance =
      pred.predictedIsGrievance ?? pred.predictedDepartment !== 'Not a Grievance';

    if (expectedIsGrievance) grievanceCount += 1;
    else nonGrievanceCount += 1;

    if (expectedIsGrievance && predictedIsGrievance) tp += 1;
    else if (!expectedIsGrievance && predictedIsGrievance) fp += 1;
    else if (!expectedIsGrievance && !predictedIsGrievance) tn += 1;
    else fn += 1;
  }

  const precision = safeDivide(tp, tp + fp);
  const recall = safeDivide(tp, tp + fn);

  return {
    total: predictions.length,
    grievanceCount,
    nonGrievanceCount,
    accuracy: safeDivide(tp + tn, predictions.length),
    precision,
    recall,
    f1: computeF1(precision, recall),
    falsePositiveRateOnDistractors: safeDivide(fp, nonGrievanceCount),
  };
}

/**
 * Evaluates multi-class predictions (Department or Urgency) against ground truth.
 */
export function evaluateClassification<TLabel extends string>(
  predictions: readonly ModelPredictionRecord[],
  labelsOrder: readonly TLabel[],
  getExpected: (emailId: string) => TLabel,
  getPredicted: (pred: ModelPredictionRecord) => TLabel,
): ClassificationReport {
  let correct = 0;
  const tp = new Map<TLabel, number>();
  const fp = new Map<TLabel, number>();
  const fn = new Map<TLabel, number>();
  const support = new Map<TLabel, number>();

  for (const label of labelsOrder) {
    tp.set(label, 0);
    fp.set(label, 0);
    fn.set(label, 0);
    support.set(label, 0);
  }

  for (const pred of predictions) {
    const expected = getExpected(pred.emailId);
    const predicted = getPredicted(pred);

    support.set(expected, (support.get(expected) ?? 0) + 1);
    if (predicted === expected) {
      correct += 1;
      tp.set(expected, (tp.get(expected) ?? 0) + 1);
    } else {
      fp.set(predicted, (fp.get(predicted) ?? 0) + 1);
      fn.set(expected, (fn.get(expected) ?? 0) + 1);
    }
  }

  const perClass: ClassMetrics[] = labelsOrder.map((label) => {
    const labelTp = tp.get(label) ?? 0;
    const labelFp = fp.get(label) ?? 0;
    const labelFn = fn.get(label) ?? 0;
    const labelSupport = support.get(label) ?? 0;
    const precision = safeDivide(labelTp, labelTp + labelFp);
    const recall = safeDivide(labelTp, labelTp + labelFn);
    return {
      label,
      support: labelSupport,
      truePositives: labelTp,
      falsePositives: labelFp,
      falseNegatives: labelFn,
      precision,
      recall,
      f1: computeF1(precision, recall),
    };
  });

  const activeClasses = perClass.filter((c) => c.support > 0);
  const macroF1 = safeDivide(
    activeClasses.reduce((sum, c) => sum + c.f1, 0),
    activeClasses.length,
  );

  return {
    total: predictions.length,
    accuracy: safeDivide(correct, predictions.length),
    macroF1,
    perClass,
  };
}

/**
 * Evaluates incident grouping / clustering quality using cluster purity (`EvaluationRun.groupingPurity`),
 * pairwise F1, B-Cubed F1, false merge count, missed related count, and singleton separation rate.
 */
export function evaluateIncidentGrouping(
  predictions: readonly ModelPredictionRecord[],
  groundTruth: GroundTruthLabels = GROUND_TRUTH_LABELS,
): IncidentGroupingReport {
  const n = predictions.length;
  const predClusterById = new Map<string, string>();
  const goldClusterById = new Map<string, string>();
  const predGroups = new Map<string, Set<string>>();
  const goldGroups = new Map<string, Set<string>>();

  for (const pred of predictions) {
    const gt = groundTruth.byEmailId[pred.emailId];
    if (!gt) {
      throw new Error(`Unknown emailId in predictions: ${pred.emailId}`);
    }
    const goldKey = gt.expectedIncidentId ?? `__SINGLETON__${pred.emailId}`;
    const predKey = pred.predictedClusterId;

    predClusterById.set(pred.emailId, predKey);
    goldClusterById.set(pred.emailId, goldKey);

    if (!predGroups.has(predKey)) predGroups.set(predKey, new Set());
    predGroups.get(predKey)!.add(pred.emailId);

    if (!goldGroups.has(goldKey)) goldGroups.set(goldKey, new Set());
    goldGroups.get(goldKey)!.add(pred.emailId);
  }

  let sameGoldAndPred = 0;
  let samePredPairs = 0;
  let sameGoldPairs = 0;
  let falseMergePairs = 0;
  let missedRelatedPairs = 0;
  let sameDeptSingletonPairs = 0;
  let sameDeptSingletonSeparated = 0;

  const ids = predictions.map((p) => p.emailId);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const idA = ids[i];
      const idB = ids[j];
      const sameGold = goldClusterById.get(idA) === goldClusterById.get(idB);
      const samePred = predClusterById.get(idA) === predClusterById.get(idB);

      if (sameGold) sameGoldPairs += 1;
      if (samePred) samePredPairs += 1;
      if (sameGold && samePred) sameGoldAndPred += 1;
      if (!sameGold && samePred) falseMergePairs += 1;
      if (sameGold && !samePred) missedRelatedPairs += 1;

      const gtA = groundTruth.byEmailId[idA];
      const gtB = groundTruth.byEmailId[idB];
      if (
        gtA.expectedIsGrievance &&
        gtB.expectedIsGrievance &&
        !gtA.belongsToSharedIncident &&
        !gtB.belongsToSharedIncident &&
        gtA.expectedDepartment === gtB.expectedDepartment
      ) {
        sameDeptSingletonPairs += 1;
        if (!samePred) {
          sameDeptSingletonSeparated += 1;
        }
      }
    }
  }

  // Cluster Purity: (1 / N) * sum_k max_j |predCluster_k ∩ goldCluster_j|
  let purityCorrectCount = 0;
  for (const pSet of predGroups.values()) {
    const goldCounts = new Map<string, number>();
    let maxOverlap = 0;
    for (const id of pSet) {
      const goldKey = goldClusterById.get(id)!;
      const nextCount = (goldCounts.get(goldKey) ?? 0) + 1;
      goldCounts.set(goldKey, nextCount);
      if (nextCount > maxOverlap) maxOverlap = nextCount;
    }
    purityCorrectCount += maxOverlap;
  }
  const groupingPurity = safeDivide(purityCorrectCount, n);

  const pairwisePrecision = safeDivide(sameGoldAndPred, samePredPairs);
  const pairwiseRecall = safeDivide(sameGoldAndPred, sameGoldPairs);
  const pairwiseF1 = computeF1(pairwisePrecision, pairwiseRecall);

  let bCubedPrecSum = 0;
  let bCubedRecSum = 0;

  for (const id of ids) {
    const pSet = predGroups.get(predClusterById.get(id)!)!;
    const gSet = goldGroups.get(goldClusterById.get(id)!)!;

    let intersection = 0;
    for (const member of pSet) {
      if (gSet.has(member)) intersection += 1;
    }

    bCubedPrecSum += safeDivide(intersection, pSet.size);
    bCubedRecSum += safeDivide(intersection, gSet.size);
  }

  const bCubedPrecision = safeDivide(bCubedPrecSum, n);
  const bCubedRecall = safeDivide(bCubedRecSum, n);
  const bCubedF1 = computeF1(bCubedPrecision, bCubedRecall);

  return {
    totalRecords: n,
    expectedClusterCount: goldGroups.size,
    predictedClusterCount: predGroups.size,
    groupingPurity,
    pairwisePrecision,
    pairwiseRecall,
    pairwiseF1,
    bCubedPrecision,
    bCubedRecall,
    bCubedF1,
    falseMergePairs,
    missedRelatedPairs,
    singletonSeparationRate: safeDivide(sameDeptSingletonSeparated, sameDeptSingletonPairs),
  };
}

/**
 * Evaluates binary semantic matching predictions on curated positive/negative pairs.
 */
export function evaluateSemanticMatching(
  pairPredictions: readonly SemanticPairPrediction[],
  pairs: readonly SemanticMatchPair[] = GROUND_TRUTH_LABELS.semanticMatchPairs,
): SemanticMatchingReport {
  const pairMap = new Map<string, SemanticMatchPair>();
  for (const pair of pairs) {
    pairMap.set(pair.pairId, pair);
  }

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let trapTotal = 0;
  let trapFalsePositives = 0;

  for (const pred of pairPredictions) {
    const pair = pairMap.get(pred.pairId);
    if (!pair) {
      throw new Error(`Unknown pairId in semantic predictions: ${pred.pairId}`);
    }

    if (pair.shouldMatch && pred.predictedMatch) tp += 1;
    else if (!pair.shouldMatch && pred.predictedMatch) fp += 1;
    else if (!pair.shouldMatch && !pred.predictedMatch) tn += 1;
    else if (pair.shouldMatch && !pred.predictedMatch) fn += 1;

    if (!pair.shouldMatch) {
      trapTotal += 1;
      if (pred.predictedMatch) trapFalsePositives += 1;
    }
  }

  const precision = safeDivide(tp, tp + fp);
  const recall = safeDivide(tp, tp + fn);

  return {
    totalPairs: pairPredictions.length,
    positivePairs: tp + fn,
    negativePairs: tn + fp,
    accuracy: safeDivide(tp + tn, pairPredictions.length),
    precision,
    recall,
    f1: computeF1(precision, recall),
    falseMatches: fp,
    missedRelated: fn,
    falseMatchRateOnTraps: safeDivide(trapFalsePositives, trapTotal),
  };
}

/**
 * Runs full end-to-end evaluation against actual model/pipeline outputs.
 * Never fabricates scores; requires real prediction records.
 */
export function evaluatePipeline(
  predictions: readonly ModelPredictionRecord[],
  pairPredictions?: readonly SemanticPairPrediction[],
  groundTruth: GroundTruthLabels = GROUND_TRUTH_LABELS,
): FullEvaluationReport {
  const grievanceRelevance = evaluateGrievanceRelevance(predictions, groundTruth);

  const departmentClassification = evaluateClassification<ComplaintDepartment>(
    predictions,
    COMPLAINT_DEPARTMENTS,
    (id) => {
      const gt = groundTruth.byEmailId[id];
      if (!gt) throw new Error(`Unknown emailId: ${id}`);
      return gt.expectedDepartment;
    },
    (p) => p.predictedDepartment,
  );

  const urgencyClassification = evaluateClassification<ComplaintUrgency>(
    predictions,
    COMPLAINT_URGENCY_LEVELS,
    (id) => {
      const gt = groundTruth.byEmailId[id];
      if (!gt) throw new Error(`Unknown emailId: ${id}`);
      return gt.expectedUrgency;
    },
    (p) => p.predictedUrgency,
  );

  const incidentGrouping = evaluateIncidentGrouping(predictions, groundTruth);
  const semanticMatching = pairPredictions
    ? evaluateSemanticMatching(pairPredictions, groundTruth.semanticMatchPairs)
    : null;

  return {
    datasetSize: Object.keys(groundTruth.byEmailId).length,
    evaluatedAt: new Date().toISOString(),
    grievanceRelevance,
    departmentClassification,
    urgencyClassification,
    incidentGrouping,
    semanticMatching,
  };
}
