/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Six actionable municipal grievance departments (aligned with firestore.rules & Incident schema). */
export const DEPARTMENTS = [
  'Water Supply',
  'Roads and Infrastructure',
  'Electricity',
  'Sanitation and Waste Management',
  'Public Health',
  'Police and Public Safety',
] as const;

export type Department = (typeof DEPARTMENTS)[number];

/** Full Complaint department enum (aligned with firestore.rules `isValidComplaint`). */
export const COMPLAINT_DEPARTMENTS = [
  ...DEPARTMENTS,
  'Not a Grievance',
  'Pending',
  'Unknown',
] as const;

export type ComplaintDepartment = (typeof COMPLAINT_DEPARTMENTS)[number];

/** Urgency levels for valid civic grievances and incidents. */
export const URGENCY_LEVELS = ['Critical', 'High', 'Medium', 'Low'] as const;

export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

/** Full Complaint urgency enum (aligned with firestore.rules `isValidComplaint`). */
export const COMPLAINT_URGENCY_LEVELS = [...URGENCY_LEVELS, 'Unknown'] as const;

export type ComplaintUrgency = (typeof COMPLAINT_URGENCY_LEVELS)[number];

/** Incident priority levels (aligned with firebase-blueprint.json & firestore.rules). */
export const PRIORITY_LEVELS = [
  'P1 - Immediate',
  'P2 - High',
  'P3 - Standard',
  'P4 - Routine',
] as const;

export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

/** Supported AI models in OfficerSettings (aligned with firebase-blueprint.json & firestore.rules). */
export const SUPPORTED_AI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

export type SupportedAiModel = (typeof SUPPORTED_AI_MODELS)[number];

export const SUPPORTED_EMBEDDING_MODELS = [
  'gemini-embedding-2',
  'gemini-embedding-001',
] as const;

export type SupportedEmbeddingModel = (typeof SUPPORTED_EMBEDDING_MODELS)[number];

export type LocationClarity = 'explicit' | 'ambiguous' | 'missing';

export type TestCaseCategory =
  | 'shared_incident_report'
  | 'same_dept_singleton'
  | 'false_match_trap'
  | 'missing_or_ambiguous_location'
  | 'cross_dept_boundary'
  | 'non_grievance_distractor';

export interface SyntheticSender {
  name: string;
  email: string;
}

export interface RawSyntheticEmail {
  id: string;
  subject: string;
  sender: SyntheticSender;
  receivedAt: string;
  body: string;
  location: string | null;
  locationClarity: LocationClarity;
  expectedIsGrievance?: boolean;
  expectedDepartment: ComplaintDepartment;
  expectedUrgency: ComplaintUrgency;
  expectedIncidentId: string | null;
  belongsToSharedIncident: boolean;
  classificationExplanation: string;
  relevanceExplanation?: string;
  testCategory: TestCaseCategory;
}

export interface SyntheticGrievanceEmail {
  /** Unique synthetic email identifier (matches firestore.rules isValidId pattern ^[a-zA-Z0-9_-]+$). */
  id: string;
  /** Deterministic synthetic Gmail message ID prefixed with SYNTHETIC_ for live-data isolation. */
  gmailMessageId: string;
  /** Deterministic synthetic thread ID. */
  threadId: string;
  /** Email subject line (<= 300 chars). */
  subject: string;
  /** Fictional citizen sender using reserved non-routable domains (.test / .example). */
  sender: SyntheticSender;
  /** Formatted sender string matching Complaint.sender (<= 254 chars). */
  senderString: string;
  /** ISO 8601 UTC timestamp when the synthetic email was received. */
  receivedAt: string;
  /** Natural English complaint body. */
  body: string;
  /** Alias matching Complaint.bodyText (<= 20000 chars). */
  bodyText: string;
  /** Stated location string if present in the email, or null when omitted. */
  location: string | null;
  /** Empty string when missing, matching Complaint.location (<= 240 chars). */
  locationText: string;
  /** Metadata tag indicating whether location is explicit, ambiguous, or missing. */
  locationClarity: LocationClarity;
  /** Ground-truth grievance relevance flag matching Complaint.isGrievance. */
  expectedIsGrievance: boolean;
  /** Ground-truth municipal department (or 'Not a Grievance' for distractors). */
  expectedDepartment: ComplaintDepartment;
  /** Ground-truth urgency tier ('Unknown' for non-grievance distractors). */
  expectedUrgency: ComplaintUrgency;
  /** Expected incident priority tier mapped from urgency/severity. */
  expectedPriorityLevel: PriorityLevel;
  /** Ground-truth shared incident ID if part of a multi-report cluster, otherwise null. */
  expectedIncidentId: string | null;
  /** Whether this email belongs to a shared incident cluster. */
  belongsToSharedIncident: boolean;
  /** Short human-readable explanation of expected department, urgency, and grouping. */
  classificationExplanation: string;
  /** Short explanation of why the email is or is not an actionable civic grievance. */
  relevanceExplanation: string;
  /** Test suite organization category for sliced evaluation. */
  testCategory: TestCaseCategory;
}

export interface SemanticMatchPair {
  pairId: string;
  emailIdA: string;
  emailIdB: string;
  /** True if both records refer to the exact same underlying real-world incident. */
  shouldMatch: boolean;
  /** Categorizes the challenge tested by this pair. */
  pairType:
    | 'paraphrase_same_incident'
    | 'landmark_vs_address_same_incident'
    | 'same_dept_different_incident'
    | 'lexical_overlap_false_match'
    | 'ambiguous_location_non_match'
    | 'cross_dept_similar_wording'
    | 'non_grievance_distractor_pair';
  rationale: string;
}

export interface IncidentClusterGroundTruth {
  incidentId: string;
  department: Department;
  urgency: UrgencyLevel;
  priorityLevel: PriorityLevel;
  summary: string;
  canonicalLocation: string;
  emailIds: string[];
}

export interface GroundTruthLabels {
  byEmailId: Record<
    string,
    {
      expectedIsGrievance: boolean;
      expectedDepartment: ComplaintDepartment;
      expectedUrgency: ComplaintUrgency;
      expectedPriorityLevel: PriorityLevel;
      expectedIncidentId: string | null;
      belongsToSharedIncident: boolean;
      locationClarity: LocationClarity;
      testCategory: TestCaseCategory;
    }
  >;
  incidentClusters: IncidentClusterGroundTruth[];
  singletonEmailIds: string[];
  nonGrievanceEmailIds: string[];
  semanticMatchPairs: SemanticMatchPair[];
}

export interface ModelPredictionRecord {
  emailId: string;
  predictedIsGrievance?: boolean;
  predictedDepartment: ComplaintDepartment;
  predictedUrgency: ComplaintUrgency;
  /** Predicted cluster/incident ID (every record must have a cluster ID, even singletons). */
  predictedClusterId: string;
}

export interface SemanticPairPrediction {
  pairId: string;
  predictedMatch: boolean;
  similarityScore?: number;
}

export interface RelevanceReport {
  total: number;
  grievanceCount: number;
  nonGrievanceCount: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  /** False positive rate on non-grievance distractors (misclassified as actionable grievances). */
  falsePositiveRateOnDistractors: number;
}

export interface ClassMetrics {
  label: string;
  support: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface ClassificationReport {
  total: number;
  accuracy: number;
  macroF1: number;
  perClass: ClassMetrics[];
}

export interface IncidentGroupingReport {
  totalRecords: number;
  expectedClusterCount: number;
  predictedClusterCount: number;
  /** Cluster purity in [0, 1] matching EvaluationRun.groupingPurity. */
  groupingPurity: number;
  pairwisePrecision: number;
  pairwiseRecall: number;
  pairwiseF1: number;
  bCubedPrecision: number;
  bCubedRecall: number;
  bCubedF1: number;
  /** Count of false-positive same-cluster pairs (EvaluationRun.falseMatches fallback). */
  falseMergePairs: number;
  /** Count of missed same-incident pairs (EvaluationRun.missedRelated fallback). */
  missedRelatedPairs: number;
  /** Fraction of same-department singleton pairs that were NOT erroneously merged. */
  singletonSeparationRate: number;
}

export interface SemanticMatchingReport {
  totalPairs: number;
  positivePairs: number;
  negativePairs: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  falseMatches: number;
  missedRelated: number;
  /** False positive rate specifically on lexical-overlap / ambiguous-location traps. */
  falseMatchRateOnTraps: number;
}

export interface FullEvaluationReport {
  datasetSize: number;
  evaluatedAt: string;
  grievanceRelevance: RelevanceReport;
  departmentClassification: ClassificationReport;
  urgencyClassification: ClassificationReport;
  incidentGrouping: IncidentGroupingReport;
  semanticMatching: SemanticMatchingReport | null;
}

/**
 * Firestore Complaint document shape matching `firebase-blueprint.json` & `firestore.rules`.
 * Timestamps (`createdAt`, `updatedAt`) are typed generically so client/admin SDKs can inject `serverTimestamp()`.
 */
export interface FirestoreComplaintSeed<TTimestamp = string> {
  ownerId: string;
  gmailMessageId: string;
  threadId: string;
  sender: string;
  subject: string;
  bodyText: string;
  receivedAt: string;
  isGrievance: boolean;
  relevanceReason: string;
  summary: string;
  department: ComplaintDepartment;
  urgency: ComplaintUrgency;
  urgencyReason: string;
  classificationReason: string;
  location: string;
  supportingDetails: string[];
  confidence: number;
  embeddingDimensions: number;
  embeddingVector: number[];
  processingStatus: 'synced' | 'analyzed' | 'error' | 'irrelevant';
  reviewStatus: 'unreviewed' | 'approved' | 'rejected' | 'routed';
  incidentId: string;
  aiProvider: string;
  aiModelUsed: string;
  errorMessage: string;
  createdAt: TTimestamp;
  updatedAt: TTimestamp;
}

/**
 * Firestore EvaluationRun document shape matching `firebase-blueprint.json` & `firestore.rules`.
 */
export interface FirestoreEvaluationRunPayload<TTimestamp = string> {
  ownerId: string;
  datasetSize: number;
  sampleEvaluated: number;
  modelUsed: SupportedAiModel | string;
  embeddingModelUsed: SupportedEmbeddingModel | string;
  similarityThreshold: number;
  departmentAccuracy: number;
  urgencyAccuracy: number;
  matchingPrecision: number;
  matchingRecall: number;
  groupingPurity: number;
  falseMatches: number;
  missedRelated: number;
  notes: string;
  createdAt: TTimestamp;
}
