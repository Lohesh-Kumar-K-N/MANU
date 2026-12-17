import { auth, getInMemoryGmailToken } from '../firebase';
import {
  SupportedAIModel,
  SupportedEmbeddingModel,
  SystemHealthInfo,
} from '../types';

async function getAuthHeaders(includeGmailToken = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be logged into CivicPulse AI.');
  }
  const idToken = await user.getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Firebase-Id-Token': idToken,
  };

  if (includeGmailToken) {
    const gmailToken = getInMemoryGmailToken();
    if (!gmailToken) {
      throw new Error(
        'Gmail session authorization is missing or expired. Reconnect your Gmail account.'
      );
    }
    headers['X-Gmail-Access-Token'] = gmailToken;
  }
  return headers;
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function fetchSystemHealth(): Promise<SystemHealthInfo> {
  const res = await fetch('/api/health');
  return handleJsonResponse<SystemHealthInfo>(res);
}

export async function fetchConnectedGmailProfile() {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/gmail/profile', { headers });
  return handleJsonResponse<{
    firebaseUid: string;
    firebaseEmail: string;
    gmailEmail: string;
    messagesTotal: number;
    threadsTotal: number;
  }>(res);
}

export async function syncGmailInboxApi(params: {
  query: string;
  maxResults: number;
  existingIds: string[];
}) {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/gmail/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{
    profile: { emailAddress: string; messagesTotal: number; threadsTotal: number };
    newMessages: Array<{
      gmailMessageId: string;
      threadId: string;
      sender: string;
      subject: string;
      bodyText: string;
      receivedAt: string;
    }>;
    skippedDuplicates: number;
    totalListed: number;
  }>(res);
}

export async function sendApprovedGmailApi(params: {
  to: string;
  subject: string;
  bodyText: string;
  approvedByOfficer: true;
}) {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/gmail/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{
    delivered: boolean;
    messageId: string;
    threadId: string;
    sentAt: string;
  }>(res);
}

export async function analyzeComplaintsApi(params: {
  complaints: Array<{
    id: string;
    subject: string;
    sender: string;
    bodyText: string;
    receivedAt: string;
  }>;
  aiModel: SupportedAIModel;
  embeddingModel: SupportedEmbeddingModel;
}) {
  const headers = await getAuthHeaders(false);
  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{
    results: Array<{
      id: string;
      status: 'analyzed' | 'irrelevant' | 'error';
      analysis?: {
        isGrievance: boolean;
        relevanceReason: string;
        summary: string;
        department: string;
        urgency: string;
        urgencyReason: string;
        classificationReason: string;
        location: string;
        supportingDetails: string[];
        confidence: number;
        aiProvider: string;
        aiModelUsed: string;
      };
      embeddingVector?: number[];
      embeddingDimensions?: number;
      errorMessage: string;
    }>;
  }>(res);
}

export async function clusterIncidentsApi(params: {
  complaints: Array<{
    id: string;
    subject: string;
    summary: string;
    department: string;
    urgency: string;
    location: string;
    receivedAt: string;
    embeddingVector: number[];
    incidentId?: string;
  }>;
  similarityThreshold: number;
  aiModel: SupportedAIModel;
}) {
  const headers = await getAuthHeaders(false);
  const res = await fetch('/api/ai/cluster', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{
    proposals: Array<{
      title: string;
      combinedSummary: string;
      department: string;
      location: string;
      complaintIds: string[];
      reportCount: number;
      earliestDate: string;
      latestDate: string;
      urgency: 'Low' | 'Medium' | 'High' | 'Critical';
      priorityLevel: 'P1 - Immediate' | 'P2 - High' | 'P3 - Standard' | 'P4 - Routine';
      priorityScore: number;
      priorityBreakdown: string;
      groupingEvidence: string;
      avgSimilarity: number;
    }>;
  }>(res);
}

export async function fetchSyntheticDatasetApi() {
  const headers = await getAuthHeaders(false);
  const res = await fetch('/api/evaluation/dataset', { headers });
  return handleJsonResponse<{
    stats: {
      totalRecords: number;
      grievances: number;
      nonGrievances: number;
      sharedClusters: number;
      departmentsCovered: number;
      byDepartment: Record<string, number>;
      byUrgency: Record<string, number>;
    };
    records: Array<{
      id: string;
      isSyntheticTest: true;
      expectedIsGrievance: boolean;
      expectedDepartment: string;
      expectedUrgency: string;
      expectedLocation: string;
      expectedIncidentClusterId: string | null;
      subject: string;
      sender: string;
      receivedAt: string;
      bodyText: string;
    }>;
  }>(res);
}

export async function runSyntheticEvaluationApi(params: {
  aiModel: SupportedAIModel;
  embeddingModel: SupportedEmbeddingModel;
  similarityThreshold: number;
  sampleSize: number;
}) {
  const headers = await getAuthHeaders(false);
  const res = await fetch('/api/evaluation/run', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{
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
    items: Array<{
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
    }>;
    notes: string;
  }>(res);
}
