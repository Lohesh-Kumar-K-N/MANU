/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ComplaintUrgency,
  PriorityLevel,
  RawSyntheticEmail,
  SyntheticGrievanceEmail,
} from '../types.ts';

export function urgencyToPriorityLevel(urgency: ComplaintUrgency): PriorityLevel {
  switch (urgency) {
    case 'Critical':
      return 'P1 - Immediate';
    case 'High':
      return 'P2 - High';
    case 'Medium':
      return 'P3 - Standard';
    case 'Low':
    case 'Unknown':
      return 'P4 - Routine';
  }
}

export function normalizeSyntheticEmail(raw: RawSyntheticEmail): SyntheticGrievanceEmail {
  const expectedIsGrievance =
    raw.expectedIsGrievance ?? raw.expectedDepartment !== 'Not a Grievance';
  const senderString = `${raw.sender.name} <${raw.sender.email}>`.slice(0, 254);
  const locationText = (raw.location ?? '').slice(0, 240);
  const relevanceExplanation =
    raw.relevanceExplanation ??
    (expectedIsGrievance
      ? `Actionable civic grievance requiring ${raw.expectedDepartment} triage.`
      : `Non-grievance email (${raw.classificationExplanation})`);

  return {
    id: raw.id,
    gmailMessageId: `SYNTHETIC_${raw.id}`,
    threadId: `SYNTHETIC_THREAD_${raw.expectedIncidentId ?? raw.id}`,
    subject: raw.subject,
    sender: raw.sender,
    senderString,
    receivedAt: raw.receivedAt,
    body: raw.body,
    bodyText: raw.body,
    location: raw.location,
    locationText,
    locationClarity: raw.locationClarity,
    expectedIsGrievance,
    expectedDepartment: raw.expectedDepartment,
    expectedUrgency: raw.expectedUrgency,
    expectedPriorityLevel: urgencyToPriorityLevel(raw.expectedUrgency),
    expectedIncidentId: raw.expectedIncidentId,
    belongsToSharedIncident: raw.belongsToSharedIncident,
    classificationExplanation: raw.classificationExplanation,
    relevanceExplanation,
    testCategory: raw.testCategory,
  };
}

export function normalizeSyntheticEmails(
  records: readonly RawSyntheticEmail[],
): SyntheticGrievanceEmail[] {
  return records.map(normalizeSyntheticEmail);
}
