/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SyntheticGrievanceEmail } from '../types.ts';
import { ELECTRICITY_EMAILS } from './electricity.ts';
import { NON_GRIEVANCE_EMAILS } from './nonGrievance.ts';
import { POLICE_PUBLIC_SAFETY_EMAILS } from './policePublicSafety.ts';
import { PUBLIC_HEALTH_EMAILS } from './publicHealth.ts';
import { ROADS_INFRASTRUCTURE_EMAILS } from './roadsInfrastructure.ts';
import { SANITATION_WASTE_EMAILS } from './sanitationWaste.ts';
import { WATER_SUPPLY_EMAILS } from './waterSupply.ts';

/**
 * Explicit isolation marker ensuring synthetic evaluation records remain
 * strictly separated from live Gmail ingestion pipelines.
 */
export const DATASET_NAMESPACE = 'civicpulse-synthetic-eval-v2' as const;
export const IS_SYNTHETIC_DATASET = true as const;

/**
 * 240 actionable citizen grievance records across all 6 municipal departments (40 each).
 */
export const SYNTHETIC_ACTIONABLE_GRIEVANCE_DATASET: readonly SyntheticGrievanceEmail[] =
  Object.freeze([
    ...WATER_SUPPLY_EMAILS,
    ...ROADS_INFRASTRUCTURE_EMAILS,
    ...ELECTRICITY_EMAILS,
    ...SANITATION_WASTE_EMAILS,
    ...PUBLIC_HEALTH_EMAILS,
    ...POLICE_PUBLIC_SAFETY_EMAILS,
  ]);

/**
 * Full reproducible synthetic evaluation dataset (264 records):
 * - 240 actionable civic grievances (40 per department)
 * - 24 non-grievance inbox distractors (`Not a Grievance`) for `isGrievance` filtering
 */
export const SYNTHETIC_GRIEVANCE_DATASET: readonly SyntheticGrievanceEmail[] = Object.freeze([
  ...SYNTHETIC_ACTIONABLE_GRIEVANCE_DATASET,
  ...NON_GRIEVANCE_EMAILS,
]);

export {
  WATER_SUPPLY_EMAILS,
  ROADS_INFRASTRUCTURE_EMAILS,
  ELECTRICITY_EMAILS,
  SANITATION_WASTE_EMAILS,
  PUBLIC_HEALTH_EMAILS,
  POLICE_PUBLIC_SAFETY_EMAILS,
  NON_GRIEVANCE_EMAILS,
};
