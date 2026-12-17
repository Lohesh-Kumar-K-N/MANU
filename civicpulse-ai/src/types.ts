export const CIVIC_DEPARTMENTS = [
  'Water Supply',
  'Roads and Infrastructure',
  'Electricity',
  'Sanitation and Waste Management',
  'Public Health',
  'Police and Public Safety',
] as const;

export type CivicDepartment = (typeof CIVIC_DEPARTMENTS)[number];

export const URGENCY_LEVELS = ['Low', 'Medium', 'High', 'Critical'] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export type SupportedAIModel = 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
export type SupportedEmbeddingModel = 'gemini-embedding-2' | 'gemini-embedding-001';

export type NavView =
  | 'dashboard'
  | 'gmail'
  | 'inbox'
  | 'incidents'
  | 'routing'
  | 'evaluation'
  | 'settings';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'officer';
  departmentFocus: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GmailConnectionDoc {
  ownerId: string;
  gmailEmail: string;
  status: 'connected' | 'disconnected' | 'error';
  scopes: string[];
  lastSyncAt: string;
  importedCount: number;
  lastError: string;
  syncQuery: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OfficerSettingsDoc {
  ownerId: string;
  aiModel: SupportedAIModel;
  embeddingModel: SupportedEmbeddingModel;
  similarityThreshold: number;
  autoGroupProposed: boolean;
  departmentEmails: Partial<Record<CivicDepartment, string>>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComplaintDoc {
  id: string;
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
  department: CivicDepartment | 'Not a Grievance' | 'Pending' | 'Unknown';
  urgency: UrgencyLevel | 'Unknown';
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncidentDoc {
  id: string;
  ownerId: string;
  title: string;
  combinedSummary: string;
  department: CivicDepartment | 'Unknown';
  location: string;
  complaintIds: string[];
  reportCount: number;
  earliestDate: string;
  latestDate: string;
  urgency: UrgencyLevel;
  priorityLevel: 'P1 - Immediate' | 'P2 - High' | 'P3 - Standard' | 'P4 - Routine';
  priorityScore: number;
  priorityBreakdown: string;
  groupingEvidence: string;
  avgSimilarity: number;
  reviewStatus: 'proposed' | 'confirmed' | 'dismissed';
  approvedDepartment: string;
  approvedPriority: string;
  reviewedBy: string;
  reviewedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutingLogDoc {
  id: string;
  ownerId: string;
  complaintId: string;
  incidentId: string;
  targetDepartment: string;
  destinationEmail: string;
  subject: string;
  bodyPreview: string;
  decision: 'approved_sent' | 'approved_failed' | 'rejected';
  approvedByUid: string;
  approvedByEmail: string;
  deliveryMessageId: string;
  errorMessage: string;
  createdAt?: unknown;
}

export interface EvaluationRunDoc {
  id: string;
  ownerId: string;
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
  notes: string;
  createdAt?: unknown;
}

export interface SystemHealthInfo {
  status: string;
  aiProvider: string;
  geminiKeyConfigured: boolean;
  verifiedModels: {
    classification: string[];
    embeddings: Array<{ id: string; dimensions: number }>;
  };
  oauthArchitecture: {
    interactiveSessionSync: boolean;
    unattendedBackgroundRefreshSync: boolean;
    reason: string;
  };
}
