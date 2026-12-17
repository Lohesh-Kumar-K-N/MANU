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

export type PriorityLevel =
  | 'P1 - Immediate'
  | 'P2 - High'
  | 'P3 - Standard'
  | 'P4 - Routine';

export type SupportedAIModel = 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
export type SupportedEmbeddingModel = 'gemini-embedding-2' | 'gemini-embedding-001';

export interface AnalyzedComplaintOutput {
  isGrievance: boolean;
  relevanceReason: string;
  summary: string;
  department: CivicDepartment | 'Not a Grievance';
  urgency: UrgencyLevel | 'Unknown';
  urgencyReason: string;
  classificationReason: string;
  location: string;
  supportingDetails: string[];
  confidence: number;
  aiProvider: string;
  aiModelUsed: string;
}

export interface PriorityResult {
  priorityLevel: PriorityLevel;
  priorityScore: number;
  priorityBreakdown: string;
}

/**
 * Deterministic, explainable priority calculation (0-100).
 * Never uses opaque black-box scoring.
 */
export function computeExplainablePriority(params: {
  urgency: UrgencyLevel;
  reportCount: number;
  earliestDate: string;
  latestDate: string;
  location: string;
}): PriorityResult {
  const urgencyPointsMap: Record<UrgencyLevel, number> = {
    Critical: 45,
    High: 32,
    Medium: 18,
    Low: 8,
  };
  const urgencyPts = urgencyPointsMap[params.urgency] ?? 8;

  // Each citizen report adds 5 points, capped at 25
  const volumePts = Math.min(25, Math.max(1, params.reportCount) * 5);

  // Recurrence / time-span points (0-15)
  let recurrencePts = 0;
  let recurrenceLabel = 'single report';
  const t1 = Date.parse(params.earliestDate);
  const t2 = Date.parse(params.latestDate);
  if (!Number.isNaN(t1) && !Number.isNaN(t2) && params.reportCount > 1) {
    const hours = Math.max(0, Math.abs(t2 - t1) / 36e5);
    if (hours >= 48) {
      recurrencePts = 15;
      recurrenceLabel = `${Math.round(hours)}h ongoing span`;
    } else if (hours >= 12) {
      recurrencePts = 10;
      recurrenceLabel = `${Math.round(hours)}h span`;
    } else {
      recurrencePts = 6;
      recurrenceLabel = `${params.reportCount} reports within ${Math.max(1, Math.round(hours))}h`;
    }
  }

  // Evidence-backed location specificity (0-15)
  const cleanLoc = (params.location || '').trim();
  const hasKnownLoc =
    cleanLoc.length > 2 &&
    cleanLoc.toLowerCase() !== 'unknown' &&
    cleanLoc.toLowerCase() !== 'unavailable';
  const locationPts = hasKnownLoc ? 15 : 0;
  const locationLabel = hasKnownLoc ? cleanLoc : 'Unknown location';

  const score = Math.min(100, urgencyPts + volumePts + recurrencePts + locationPts);

  let priorityLevel: PriorityLevel = 'P4 - Routine';
  if (score >= 75) priorityLevel = 'P1 - Immediate';
  else if (score >= 55) priorityLevel = 'P2 - High';
  else if (score >= 35) priorityLevel = 'P3 - Standard';

  const priorityBreakdown =
    `Urgency (${params.urgency}: +${urgencyPts}) + ` +
    `Volume (${params.reportCount} report${params.reportCount === 1 ? '' : 's'}: +${volumePts}) + ` +
    `Recurrence (${recurrenceLabel}: +${recurrencePts}) + ` +
    `Location (${locationLabel}: +${locationPts}) = ${score}/100 -> ${priorityLevel}`;

  return {
    priorityLevel,
    priorityScore: score,
    priorityBreakdown,
  };
}
