/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { toFirestoreComplaintSeed } from './adapters.ts';
import {
  DATASET_NAMESPACE,
  IS_SYNTHETIC_DATASET,
  SYNTHETIC_ACTIONABLE_GRIEVANCE_DATASET,
  SYNTHETIC_GRIEVANCE_DATASET,
} from './dataset/index.ts';
import { GROUND_TRUTH_LABELS, SEMANTIC_MATCH_PAIRS } from './fixtures.ts';
import {
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_URGENCY_LEVELS,
  DEPARTMENTS,
  URGENCY_LEVELS,
  type ComplaintDepartment,
  type ComplaintUrgency,
  type LocationClarity,
  type TestCaseCategory,
} from './types.ts';

const ALLOWED_SYNTHETIC_DOMAINS = [
  '.test',
  '.example',
  'example.com',
  'example.org',
  'example.net',
];

const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function assertSyntheticEmail(email: string, recordId: string): void {
  const lower = email.toLowerCase();
  const isAllowed = ALLOWED_SYNTHETIC_DOMAINS.some((suffix) => lower.endsWith(suffix));
  if (!isAllowed) {
    throw new Error(
      `Record ${recordId} uses non-synthetic email domain "${email}". Use reserved .test/.example domains only.`,
    );
  }
}

export interface DatasetIntegritySummary {
  namespace: string;
  isSynthetic: boolean;
  totalRecords: number;
  actionableGrievanceCount: number;
  nonGrievanceDistractorCount: number;
  departmentCounts: Record<ComplaintDepartment, number>;
  urgencyCounts: Record<ComplaintUrgency, number>;
  locationClarityCounts: Record<LocationClarity, number>;
  testCategoryCounts: Record<TestCaseCategory, number>;
  sharedIncidentCount: number;
  sharedIncidentReportCount: number;
  singletonCount: number;
  semanticPairCount: number;
  positivePairCount: number;
  negativePairCount: number;
  firestoreRulesChecked: boolean;
}

export function validateSyntheticDataset(): DatasetIntegritySummary {
  if (!IS_SYNTHETIC_DATASET) {
    throw new Error('Dataset isolation flag IS_SYNTHETIC_DATASET must be true.');
  }

  if (SYNTHETIC_ACTIONABLE_GRIEVANCE_DATASET.length < 200) {
    throw new Error(
      `Expected at least 200 actionable grievance records, found ${SYNTHETIC_ACTIONABLE_GRIEVANCE_DATASET.length}.`,
    );
  }

  const seenIds = new Set<string>();
  const departmentCounts = Object.fromEntries(
    COMPLAINT_DEPARTMENTS.map((d) => [d, 0]),
  ) as Record<ComplaintDepartment, number>;
  const urgencyCounts = Object.fromEntries(
    COMPLAINT_URGENCY_LEVELS.map((u) => [u, 0]),
  ) as Record<ComplaintUrgency, number>;
  const locationClarityCounts: Record<LocationClarity, number> = {
    explicit: 0,
    ambiguous: 0,
    missing: 0,
  };
  const testCategoryCounts: Record<TestCaseCategory, number> = {
    shared_incident_report: 0,
    same_dept_singleton: 0,
    false_match_trap: 0,
    missing_or_ambiguous_location: 0,
    cross_dept_boundary: 0,
    non_grievance_distractor: 0,
  };

  let actionableGrievanceCount = 0;
  let nonGrievanceDistractorCount = 0;

  for (const record of SYNTHETIC_GRIEVANCE_DATASET) {
    if (!FIRESTORE_ID_REGEX.test(record.id)) {
      throw new Error(`Record ID ${record.id} fails firestore.rules isValidId regex.`);
    }
    if (seenIds.has(record.id)) {
      throw new Error(`Duplicate synthetic email ID: ${record.id}`);
    }
    seenIds.add(record.id);

    assertSyntheticEmail(record.sender.email, record.id);

    if (!record.subject.trim() || !record.body.trim() || !record.classificationExplanation.trim()) {
      throw new Error(`Record ${record.id} has empty required text fields.`);
    }

    // Enforce firestore.rules field length bounds
    if (record.subject.length > 300) {
      throw new Error(`Record ${record.id} subject exceeds 300 char firestore.rules limit.`);
    }
    if (record.bodyText.length > 20000) {
      throw new Error(`Record ${record.id} bodyText exceeds 20000 char firestore.rules limit.`);
    }
    if (record.senderString.length > 254) {
      throw new Error(`Record ${record.id} sender exceeds 254 char firestore.rules limit.`);
    }
    if (record.locationText.length > 240) {
      throw new Error(`Record ${record.id} location exceeds 240 char firestore.rules limit.`);
    }
    if (record.gmailMessageId.length > 160 || record.threadId.length > 160) {
      throw new Error(`Record ${record.id} gmailMessageId/threadId exceeds 160 char limit.`);
    }
    if (record.relevanceExplanation.length > 600) {
      throw new Error(`Record ${record.id} relevanceExplanation exceeds 600 char limit.`);
    }

    if (Number.isNaN(Date.parse(record.receivedAt))) {
      throw new Error(`Record ${record.id} has invalid receivedAt timestamp: ${record.receivedAt}`);
    }

    if (record.locationClarity === 'missing' && record.location !== null) {
      throw new Error(`Record ${record.id} marked missing location must have location = null.`);
    }
    if (record.locationClarity !== 'missing' && (!record.location || !record.location.trim())) {
      throw new Error(
        `Record ${record.id} marked ${record.locationClarity} must provide location text.`,
      );
    }

    if (!record.expectedIsGrievance) {
      if (record.expectedDepartment !== 'Not a Grievance') {
        throw new Error(`Non-grievance ${record.id} must have expectedDepartment='Not a Grievance'.`);
      }
      if (record.expectedUrgency !== 'Unknown') {
        throw new Error(`Non-grievance ${record.id} must have expectedUrgency='Unknown'.`);
      }
      if (record.belongsToSharedIncident || record.expectedIncidentId !== null) {
        throw new Error(`Non-grievance ${record.id} cannot belong to a shared incident.`);
      }
      nonGrievanceDistractorCount += 1;
    } else {
      if (record.expectedDepartment === 'Not a Grievance' || record.expectedUrgency === 'Unknown') {
        throw new Error(`Grievance ${record.id} must have an actionable department and urgency.`);
      }
      if (record.belongsToSharedIncident && !record.expectedIncidentId) {
        throw new Error(`Record ${record.id} belongsToSharedIncident=true requires expectedIncidentId.`);
      }
      if (!record.belongsToSharedIncident && record.expectedIncidentId !== null) {
        throw new Error(
          `Record ${record.id} belongsToSharedIncident=false must have expectedIncidentId=null.`,
        );
      }
      actionableGrievanceCount += 1;
    }

    // Verify Firestore Complaint seed adapter produces valid payload
    const seed = toFirestoreComplaintSeed(record, 'synthetic_eval_officer', {
      createdAt: record.receivedAt,
      updatedAt: record.receivedAt,
    });
    if (!seed.gmailMessageId.startsWith('SYNTHETIC_')) {
      throw new Error(`Seed for ${record.id} must remain isolated with SYNTHETIC_ prefix.`);
    }

    departmentCounts[record.expectedDepartment] += 1;
    urgencyCounts[record.expectedUrgency] += 1;
    locationClarityCounts[record.locationClarity] += 1;
    testCategoryCounts[record.testCategory] += 1;
  }

  for (const dept of DEPARTMENTS) {
    if (departmentCounts[dept] === 0) {
      throw new Error(`Department "${dept}" has 0 records.`);
    }
  }
  if (departmentCounts['Not a Grievance'] === 0) {
    throw new Error('Expected non-grievance distractors ("Not a Grievance") to be present.');
  }

  for (const urgency of URGENCY_LEVELS) {
    if (urgencyCounts[urgency] === 0) {
      throw new Error(`Urgency "${urgency}" has 0 records.`);
    }
  }

  for (const cluster of GROUND_TRUTH_LABELS.incidentClusters) {
    if (!FIRESTORE_ID_REGEX.test(cluster.incidentId)) {
      throw new Error(`Incident ID ${cluster.incidentId} fails firestore.rules isValidId regex.`);
    }
    if (cluster.emailIds.length < 2 || cluster.emailIds.length > 50) {
      throw new Error(
        `Shared incident ${cluster.incidentId} has ${cluster.emailIds.length} records; expected 2..50.`,
      );
    }
    if (cluster.summary.length > 2000 || cluster.canonicalLocation.length > 240) {
      throw new Error(`Shared incident ${cluster.incidentId} exceeds firestore.rules length limits.`);
    }
    for (const id of cluster.emailIds) {
      const label = GROUND_TRUTH_LABELS.byEmailId[id];
      if (!label || !label.expectedIsGrievance || label.expectedDepartment !== cluster.department) {
        throw new Error(`Incident ${cluster.incidentId} member ${id} has mismatched department.`);
      }
    }
  }

  const seenPairs = new Set<string>();
  let positivePairCount = 0;
  let negativePairCount = 0;

  for (const pair of SEMANTIC_MATCH_PAIRS) {
    if (seenPairs.has(pair.pairId)) {
      throw new Error(`Duplicate semantic pair ID: ${pair.pairId}`);
    }
    seenPairs.add(pair.pairId);

    const a = GROUND_TRUTH_LABELS.byEmailId[pair.emailIdA];
    const b = GROUND_TRUTH_LABELS.byEmailId[pair.emailIdB];
    if (!a || !b) {
      throw new Error(`Semantic pair ${pair.pairId} references missing record ID.`);
    }

    const actuallySameIncident =
      a.expectedIsGrievance &&
      b.expectedIsGrievance &&
      a.belongsToSharedIncident &&
      b.belongsToSharedIncident &&
      a.expectedIncidentId !== null &&
      a.expectedIncidentId === b.expectedIncidentId;

    if (pair.shouldMatch !== actuallySameIncident) {
      throw new Error(
        `Semantic pair ${pair.pairId} (${pair.emailIdA}, ${pair.emailIdB}) shouldMatch=${pair.shouldMatch} contradicts incident labels.`,
      );
    }

    if (pair.shouldMatch) positivePairCount += 1;
    else negativePairCount += 1;
  }

  const sharedIncidentReportCount = GROUND_TRUTH_LABELS.incidentClusters.reduce(
    (sum, c) => sum + c.emailIds.length,
    0,
  );

  return {
    namespace: DATASET_NAMESPACE,
    isSynthetic: IS_SYNTHETIC_DATASET,
    totalRecords: SYNTHETIC_GRIEVANCE_DATASET.length,
    actionableGrievanceCount,
    nonGrievanceDistractorCount,
    departmentCounts,
    urgencyCounts,
    locationClarityCounts,
    testCategoryCounts,
    sharedIncidentCount: GROUND_TRUTH_LABELS.incidentClusters.length,
    sharedIncidentReportCount,
    singletonCount: GROUND_TRUTH_LABELS.singletonEmailIds.length,
    semanticPairCount: SEMANTIC_MATCH_PAIRS.length,
    positivePairCount,
    negativePairCount,
    firestoreRulesChecked: true,
  };
}

// Allow direct CLI execution via `npx tsx src/evaluation/validateDataset.ts`
const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.endsWith('validateDataset.ts'));

if (isDirectCli) {
  const summary = validateSyntheticDataset();
  console.log('CivicPulse AI Synthetic Dataset Validation Passed:');
  console.log(JSON.stringify(summary, null, 2));
}
