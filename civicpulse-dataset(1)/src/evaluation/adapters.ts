/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  FirestoreComplaintSeed,
  FirestoreEvaluationRunPayload,
  FullEvaluationReport,
  SupportedAiModel,
  SupportedEmbeddingModel,
  SyntheticGrievanceEmail,
} from './types.ts';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function assertValidOwnerId(ownerId: string): void {
  if (!VALID_ID_REGEX.test(ownerId)) {
    throw new Error(
      `Invalid Firestore ownerId "${ownerId}". Must match ^[a-zA-Z0-9_-]{1,128}$ per firestore.rules.`,
    );
  }
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Converts a synthetic grievance email into a `Complaint` seed document strictly
 * satisfying `firebase-blueprint.json` and `firestore.rules` (`isValidComplaint`).
 *
 * Pre-triage defaults (`processingStatus: 'synced'`, `department: 'Pending'`,
 * `urgency: 'Unknown'`) allow the app's real AI pipeline to process synthetic records
 * identically to ingested emails while keeping `gmailMessageId` prefixed with `SYNTHETIC_`.
 */
export function toFirestoreComplaintSeed<TTimestamp = string>(
  record: SyntheticGrievanceEmail,
  ownerId: string,
  timestamps: { createdAt: TTimestamp; updatedAt: TTimestamp },
): FirestoreComplaintSeed<TTimestamp> {
  assertValidOwnerId(ownerId);

  return {
    ownerId,
    gmailMessageId: record.gmailMessageId.slice(0, 160),
    threadId: record.threadId.slice(0, 160),
    sender: record.senderString.slice(0, 254),
    subject: record.subject.slice(0, 300),
    bodyText: record.bodyText.slice(0, 20000),
    receivedAt: record.receivedAt.slice(0, 64),
    isGrievance: true,
    relevanceReason: '',
    summary: '',
    department: 'Pending',
    urgency: 'Unknown',
    urgencyReason: '',
    classificationReason: '',
    location: record.locationText.slice(0, 240),
    supportingDetails: [],
    confidence: 0,
    embeddingDimensions: 0,
    embeddingVector: [],
    processingStatus: 'synced',
    reviewStatus: 'unreviewed',
    incidentId: '',
    aiProvider: '',
    aiModelUsed: '',
    errorMessage: '',
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  };
}

export interface EvaluationRunAdapterConfig<TTimestamp = string> {
  ownerId: string;
  modelUsed: SupportedAiModel | string;
  embeddingModelUsed: SupportedEmbeddingModel | string;
  similarityThreshold: number;
  createdAt: TTimestamp;
  notes?: string;
}

/**
 * Converts a measured `FullEvaluationReport` into the exact `EvaluationRun` Firestore
 * payload validated by `isValidEvaluationRun` in `firestore.rules`.
 */
export function toEvaluationRunPayload<TTimestamp = string>(
  report: FullEvaluationReport,
  config: EvaluationRunAdapterConfig<TTimestamp>,
): FirestoreEvaluationRunPayload<TTimestamp> {
  assertValidOwnerId(config.ownerId);

  const matchingPrecision =
    report.semanticMatching?.precision ?? report.incidentGrouping.pairwisePrecision;
  const matchingRecall =
    report.semanticMatching?.recall ?? report.incidentGrouping.pairwiseRecall;
  const falseMatches =
    report.semanticMatching?.falseMatches ?? report.incidentGrouping.falseMergePairs;
  const missedRelated =
    report.semanticMatching?.missedRelated ?? report.incidentGrouping.missedRelatedPairs;

  const defaultNotes = [
    `Relevance acc ${(report.grievanceRelevance.accuracy * 100).toFixed(1)}%`,
    `Dept acc ${(report.departmentClassification.accuracy * 100).toFixed(1)}%`,
    `Urgency acc ${(report.urgencyClassification.accuracy * 100).toFixed(1)}%`,
    `Purity ${(report.incidentGrouping.groupingPurity * 100).toFixed(1)}%`,
  ].join(' | ');

  return {
    ownerId: config.ownerId,
    datasetSize: report.datasetSize,
    sampleEvaluated: report.departmentClassification.total,
    modelUsed: config.modelUsed.slice(0, 80),
    embeddingModelUsed: config.embeddingModelUsed.slice(0, 80),
    similarityThreshold: clamp01(config.similarityThreshold),
    departmentAccuracy: clamp01(report.departmentClassification.accuracy),
    urgencyAccuracy: clamp01(report.urgencyClassification.accuracy),
    matchingPrecision: clamp01(matchingPrecision),
    matchingRecall: clamp01(matchingRecall),
    groupingPurity: clamp01(report.incidentGrouping.groupingPurity),
    falseMatches: Math.max(0, Math.round(falseMatches)),
    missedRelated: Math.max(0, Math.round(missedRelated)),
    notes: (config.notes ?? defaultNotes).slice(0, 1000),
    createdAt: config.createdAt,
  };
}
