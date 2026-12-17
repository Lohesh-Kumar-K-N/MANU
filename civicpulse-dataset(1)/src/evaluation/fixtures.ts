/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SYNTHETIC_GRIEVANCE_DATASET } from './dataset/index.ts';
import { urgencyToPriorityLevel } from './dataset/normalize.ts';
import type {
  Department,
  GroundTruthLabels,
  IncidentClusterGroundTruth,
  SemanticMatchPair,
  UrgencyLevel,
} from './types.ts';

interface IncidentMetadata {
  department: Department;
  urgency: UrgencyLevel;
  summary: string;
  canonicalLocation: string;
}

const INCIDENT_METADATA: Record<string, IncidentMetadata> = {
  'INC-WS-01': {
    department: 'Water Supply',
    urgency: 'Critical',
    summary: 'Major water main rupture flooding street and basements at Oakridge Ave & 4th St',
    canonicalLocation: 'Oakridge Ave & 4th St',
  },
  'INC-WS-02': {
    department: 'Water Supply',
    urgency: 'High',
    summary: 'Brown/rusty sediment and metallic tap water across Maplewood Terrace & Birch Lane',
    canonicalLocation: 'Maplewood Terrace & Birch Lane',
  },
  'INC-WS-03': {
    department: 'Water Supply',
    urgency: 'High',
    summary: 'Complete loss of water pressure on Cedar Hill Loop & Summit Court',
    canonicalLocation: 'Cedar Hill Loop & Summit Court',
  },
  'INC-WS-04': {
    department: 'Water Supply',
    urgency: 'High',
    summary: 'Sheared fire hydrant gushing at Riverbend Park East Gate',
    canonicalLocation: 'Riverbend Park East Gate',
  },
  'INC-RI-01': {
    department: 'Roads and Infrastructure',
    urgency: 'Critical',
    summary: 'Roadbed collapse and sinkhole under Elm Street rail underpass',
    canonicalLocation: 'Elm Street Rail Underpass',
  },
  'INC-RI-02': {
    department: 'Roads and Infrastructure',
    urgency: 'High',
    summary: 'Fallen oak tree and mudslide blocking both lanes of Ridgeview Canyon Rd near milepost 3',
    canonicalLocation: 'Ridgeview Canyon Rd Milepost 3',
  },
  'INC-RI-03': {
    department: 'Roads and Infrastructure',
    urgency: 'High',
    summary: 'Knocked-down traffic signal mast and dark intersection at Harbor Blvd & 8th Ave',
    canonicalLocation: 'Harbor Blvd & 8th Ave',
  },
  'INC-RI-04': {
    department: 'Roads and Infrastructure',
    urgency: 'Medium',
    summary: 'Severe tire-damaging pothole cluster on Lincoln Highway eastbound past Exit 14',
    canonicalLocation: 'Lincoln Highway EB past Exit 14',
  },
  'INC-EL-01': {
    department: 'Electricity',
    urgency: 'Critical',
    summary: 'Snapped live electrical line arcing and sparking outside St. Jude Elementary on Sycamore Ave',
    canonicalLocation: '615 Sycamore Ave & 6th St',
  },
  'INC-EL-02': {
    department: 'Electricity',
    urgency: 'High',
    summary: 'Pole transformer blowout causing multi-block blackout in Sunnyside District',
    canonicalLocation: 'Sunnyside Plaza / Fernwood / Beacon',
  },
  'INC-EL-03': {
    department: 'Electricity',
    urgency: 'Medium',
    summary: 'Streetlight circuit outage leaving Waterfront Promenade dark from Pier 2 to Pier 5',
    canonicalLocation: 'Waterfront Promenade Pier 2-5',
  },
  'INC-EL-04': {
    department: 'Electricity',
    urgency: 'High',
    summary: 'Severe voltage fluctuations and brownouts damaging appliances in Brookside Villas',
    canonicalLocation: 'Brookside Villas',
  },
  'INC-SW-01': {
    department: 'Sanitation and Waste Management',
    urgency: 'Critical',
    summary: 'Raw sanitary sewer manhole overflow in Laurel Alley behind 300 block W 3rd St',
    canonicalLocation: 'Laurel Alley behind 300 block W 3rd St',
  },
  'INC-SW-02': {
    department: 'Sanitation and Waste Management',
    urgency: 'High',
    summary: 'Two consecutive weeks of missed municipal trash pickup across Birchwood Estates',
    canonicalLocation: 'Birchwood Estates',
  },
  'INC-SW-03': {
    department: 'Sanitation and Waste Management',
    urgency: 'High',
    summary: 'Large illegal dump of mattresses, rubble, and leaking paint at Mill Creek Cul-de-Sac',
    canonicalLocation: 'Mill Creek Cul-de-Sac',
  },
  'INC-SW-04': {
    department: 'Sanitation and Waste Management',
    urgency: 'Medium',
    summary: 'Overflowing park trash cans attracting raccoons and wasps at Lakeside Pavilion',
    canonicalLocation: 'Lakeside Pavilion',
  },
  'INC-PH-01': {
    department: 'Public Health',
    urgency: 'Critical',
    summary: 'Suspected foodborne illness outbreak linked to Golden Dragon Buffet at 210 E Elm St',
    canonicalLocation: '210 East Elm St (Golden Dragon Buffet)',
  },
  'INC-PH-02': {
    department: 'Public Health',
    urgency: 'Critical',
    summary: 'Toxic burning-plastic and chemical smoke plume from Old Foundry Yard affecting Westside Elementary',
    canonicalLocation: '900 West Industrial / Old Foundry Yard',
  },
  'INC-PH-03': {
    department: 'Public Health',
    urgency: 'High',
    summary: 'Active rodent infestation contaminating food shelves and deli at Westgate Food Mart',
    canonicalLocation: '550 Westgate Plaza (Westgate Food Mart)',
  },
  'INC-PH-04': {
    department: 'Public Health',
    urgency: 'Medium',
    summary: 'Stagnant algae-filled foundation pit breeding mosquitoes at 9th St & Alder Ave',
    canonicalLocation: '9th Street & Alder Ave Vacant Lot',
  },
  'INC-PS-01': {
    department: 'Police and Public Safety',
    urgency: 'High',
    summary: 'Coordinated overnight car break-ins and catalytic converter thefts at Hawthorne Garage & 7th St',
    canonicalLocation: 'Hawthorne Municipal Garage / 7th St',
  },
  'INC-PS-02': {
    department: 'Police and Public Safety',
    urgency: 'High',
    summary: 'Midnight illegal street racing and intersection takeovers along River Road corridor',
    canonicalLocation: 'River Road Corridor',
  },
  'INC-PS-03': {
    department: 'Police and Public Safety',
    urgency: 'Critical',
    summary: 'Aggressive pack of four stray dogs cornering students near Oakwood Middle School',
    canonicalLocation: 'Oakwood Middle School, Spruce St',
  },
  'INC-PS-04': {
    department: 'Police and Public Safety',
    urgency: 'Medium',
    summary: 'Overnight copper wire theft and CCTV vandalism on Union Transit Pedestrian Footbridge',
    canonicalLocation: 'Union Transit Pedestrian Footbridge',
  },
};

/**
 * Curated semantic matching benchmark pairs (64 pairs: 24 positive matches + 40 hard negative traps).
 * Evaluates paraphrase recognition, landmark-to-address linking, non-grievance separation, and trap resistance.
 */
export const SEMANTIC_MATCH_PAIRS: readonly SemanticMatchPair[] = Object.freeze([
  // --- Positive pairs: Paraphrases & Landmark-vs-Address across all 6 departments ---
  {
    pairId: 'PAIR-POS-01',
    emailIdA: 'SYN-WS-001',
    emailIdB: 'SYN-WS-002',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Both describe the Oakridge & 4th St main break; B uses "corner bakery" landmark.',
  },
  {
    pairId: 'PAIR-POS-02',
    emailIdA: 'SYN-WS-003',
    emailIdB: 'SYN-WS-005',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Both describe INC-WS-01; SYN-WS-005 omits street address and mentions roaring main near laundromat.',
  },
  {
    pairId: 'PAIR-POS-03',
    emailIdA: 'SYN-WS-006',
    emailIdB: 'SYN-WS-007',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Brown gritty tap water vs rust-red laundry staining & weak iced tea water on Maplewood Terrace.',
  },
  {
    pairId: 'PAIR-POS-04',
    emailIdA: 'SYN-WS-011',
    emailIdB: 'SYN-WS-012',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Zero water pressure on Cedar Hill Loop vs sputtering dry taps on adjacent Summit Court (INC-WS-03).',
  },
  {
    pairId: 'PAIR-POS-05',
    emailIdA: 'SYN-WS-015',
    emailIdB: 'SYN-WS-016',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Sheared fire hydrant at Riverbend Park East Gate vs "geyser by eastern park entrance".',
  },
  {
    pairId: 'PAIR-POS-06',
    emailIdA: 'SYN-RI-001',
    emailIdB: 'SYN-RI-004',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Elm Street rail underpass sinkhole vs downtown rail viaduct cave-in.',
  },
  {
    pairId: 'PAIR-POS-07',
    emailIdA: 'SYN-RI-002',
    emailIdB: 'SYN-RI-005',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Elm St under train bridge vs missing-location "dipped road under the railroad tracks".',
  },
  {
    pairId: 'PAIR-POS-08',
    emailIdA: 'SYN-RI-006',
    emailIdB: 'SYN-RI-008',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Fallen oak on Ridgeview Canyon Rd milepost 3 vs school bus blocked by downed trunk at hairpin bend.',
  },
  {
    pairId: 'PAIR-POS-09',
    emailIdA: 'SYN-RI-010',
    emailIdB: 'SYN-RI-012',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Harbor Blvd & 8th Ave knocked-down signal pole vs "by the harbor ferry terminal".',
  },
  {
    pairId: 'PAIR-POS-10',
    emailIdA: 'SYN-RI-015',
    emailIdB: 'SYN-RI-016',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Crater potholes vs chunks of broken concrete and deep ruts on Lincoln Hwy EB past Exit 14.',
  },
  {
    pairId: 'PAIR-POS-11',
    emailIdA: 'SYN-EL-001',
    emailIdB: 'SYN-EL-005',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Sparking wire at St. Jude Elementary vs missing-address "fallen wire by the elementary school crossing".',
  },
  {
    pairId: 'PAIR-POS-12',
    emailIdA: 'SYN-EL-006',
    emailIdB: 'SYN-EL-008',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Transformer explosion behind Sunnyside Plaza vs "grey drum on the utility pole" sparking behind Beacon St shops.',
  },
  {
    pairId: 'PAIR-POS-13',
    emailIdA: 'SYN-EL-011',
    emailIdB: 'SYN-EL-012',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Waterfront Promenade Pier 2-5 streetlights out vs "boardwalk lights near Piers 3 and 4".',
  },
  {
    pairId: 'PAIR-POS-14',
    emailIdA: 'SYN-EL-015',
    emailIdB: 'SYN-EL-016',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Dimming/surging appliances vs 140V overvoltage & dead outlets in Brookside Villas.',
  },
  {
    pairId: 'PAIR-POS-15',
    emailIdA: 'SYN-SW-001',
    emailIdB: 'SYN-SW-005',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Laurel Alley raw sewage manhole vs "alley by the noodle restaurant".',
  },
  {
    pairId: 'PAIR-POS-16',
    emailIdA: 'SYN-SW-006',
    emailIdB: 'SYN-SW-008',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Skipped garbage trucks vs 14 days without municipal refuse collection in Birchwood.',
  },
  {
    pairId: 'PAIR-POS-17',
    emailIdA: 'SYN-SW-011',
    emailIdB: 'SYN-SW-012',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Dumped mattresses & drywall vs "fly-tipping contractor rubble" at Mill Creek dead end.',
  },
  {
    pairId: 'PAIR-POS-18',
    emailIdA: 'SYN-PH-001',
    emailIdB: 'SYN-PH-002',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Golden Dragon Buffet food poisoning vs "buffet on East Elm Street" workplace outbreak.',
  },
  {
    pairId: 'PAIR-POS-19',
    emailIdA: 'SYN-PH-006',
    emailIdB: 'SYN-PH-010',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Old Foundry smoke at Westside Elementary vs missing-address Westside Elementary burning-rubber inhalation.',
  },
  {
    pairId: 'PAIR-POS-20',
    emailIdA: 'SYN-PH-011',
    emailIdB: 'SYN-PH-012',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Rats in bread aisle at Westgate Food Mart vs mouse droppings on cereal boxes at Westgate grocery.',
  },
  {
    pairId: 'PAIR-POS-21',
    emailIdA: 'SYN-PH-015',
    emailIdB: 'SYN-PH-016',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: 'Mosquito larvae in stagnant lot pool at 9th & Alder vs larvicide request for flooded lot.',
  },
  {
    pairId: 'PAIR-POS-22',
    emailIdA: 'SYN-PS-001',
    emailIdB: 'SYN-PS-005',
    shouldMatch: true,
    pairType: 'landmark_vs_address_same_incident',
    rationale: 'Hawthorne Garage Level 2 smash-and-grab vs ambiguous "second floor of the downtown garage".',
  },
  {
    pairId: 'PAIR-POS-23',
    emailIdA: 'SYN-PS-006',
    emailIdB: 'SYN-PS-008',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: '100 mph drag races vs midnight street takeover spectators on River Road.',
  },
  {
    pairId: 'PAIR-POS-24',
    emailIdA: 'SYN-PS-011',
    emailIdB: 'SYN-PS-013',
    shouldMatch: true,
    pairType: 'paraphrase_same_incident',
    rationale: '4 aggressive dogs chasing kids vs Oakwood Middle campus lockdown over roaming dog pack.',
  },

  // --- Hard Negative Pairs ---
  {
    pairId: 'PAIR-NEG-01',
    emailIdA: 'SYN-WS-001',
    emailIdB: 'SYN-WS-027',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Both mention Oakridge Ave & water pressure, but SYN-WS-027 is a minor upstairs-sink check 7 days later.',
  },
  {
    pairId: 'PAIR-NEG-02',
    emailIdA: 'SYN-WS-001',
    emailIdB: 'SYN-WS-037',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'SYN-WS-037 mentions "4th Street" and "water main" in title, but is a trailhead drinking fountain leak 11 days later.',
  },
  {
    pairId: 'PAIR-NEG-03',
    emailIdA: 'SYN-WS-006',
    emailIdB: 'SYN-WS-029',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both describe rusty orange tap water, but SYN-WS-029 has no location and arrives a week later.',
  },
  {
    pairId: 'PAIR-NEG-04',
    emailIdA: 'SYN-WS-006',
    emailIdB: 'SYN-WS-034',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Rusty sediment (INC-WS-02) vs harmless dissolved air bubbles ("milky") on Juniper Way.',
  },
  {
    pairId: 'PAIR-NEG-05',
    emailIdA: 'SYN-WS-015',
    emailIdB: 'SYN-WS-025',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Sheared gushing hydrant at Riverbend Park vs slow dripping hydrant cap at 55 Quarry Rd.',
  },
  {
    pairId: 'PAIR-NEG-06',
    emailIdA: 'SYN-WS-001',
    emailIdB: 'SYN-RI-003',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Potable water main flooding street (Water) vs stormwater pooled over collapsed underpass roadbed (Roads).',
  },
  {
    pairId: 'PAIR-NEG-07',
    emailIdA: 'SYN-WS-038',
    emailIdB: 'SYN-RI-022',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Burst potable supply riser (Water) vs clogged street storm catch basin pooling water (Roads).',
  },
  {
    pairId: 'PAIR-NEG-08',
    emailIdA: 'SYN-RI-015',
    emailIdB: 'SYN-RI-025',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Lincoln Highway EB Exit 14 pothole cluster vs single westbound pothole at Exit 2 days later.',
  },
  {
    pairId: 'PAIR-NEG-09',
    emailIdA: 'SYN-RI-010',
    emailIdB: 'SYN-RI-026',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Harbor Blvd & 8th knocked-down signal pole vs burned-out turn arrow at Harbor Blvd & 1st St.',
  },
  {
    pairId: 'PAIR-NEG-10',
    emailIdA: 'SYN-RI-006',
    emailIdB: 'SYN-RI-035',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Ridgeview Canyon mudslide/tree vs dump-truck clay mud on Riverfront bike lane 10 days later.',
  },
  {
    pairId: 'PAIR-NEG-11',
    emailIdA: 'SYN-EL-011',
    emailIdB: 'SYN-EL-023',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Waterfront Promenade Pier 2-5 circuit outage vs single dark lamp at Pier 12 loading dock days later.',
  },
  {
    pairId: 'PAIR-NEG-12',
    emailIdA: 'SYN-EL-001',
    emailIdB: 'SYN-EL-024',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Downed sparking wire at St. Jude School vs overhead splice sparking on Quarry Road 8 days later.',
  },
  {
    pairId: 'PAIR-NEG-13',
    emailIdA: 'SYN-EL-015',
    emailIdB: 'SYN-EL-033',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Severe Brookside voltage surges vs mild AC startup lamp flicker on Maplewood Lane.',
  },
  {
    pairId: 'PAIR-NEG-14',
    emailIdA: 'SYN-EL-011',
    emailIdB: 'SYN-RI-034',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Dark promenade streetlamps (Electricity) vs missing road reflectors on dark Quarry Rd curve (Roads).',
  },
  {
    pairId: 'PAIR-NEG-15',
    emailIdA: 'SYN-EL-031',
    emailIdB: 'SYN-RI-011',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Streetlamps dark with working traffic lights (Electricity) vs traffic lights black at Harbor & 8th (Roads).',
  },
  {
    pairId: 'PAIR-NEG-16',
    emailIdA: 'SYN-SW-006',
    emailIdB: 'SYN-SW-028',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Birchwood 2-week missed pickup vs locationless "second week missed garbage" 8 days later.',
  },
  {
    pairId: 'PAIR-NEG-17',
    emailIdA: 'SYN-SW-006',
    emailIdB: 'SYN-SW-026',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Birchwood subdivision route failure vs single skipped cart at 418 Oakridge Ave.',
  },
  {
    pairId: 'PAIR-NEG-18',
    emailIdA: 'SYN-SW-011',
    emailIdB: 'SYN-SW-040',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Illegal dumping of mattresses at Mill Creek vs scheduled residential mattress pickup request at 114 Magnolia.',
  },
  {
    pairId: 'PAIR-NEG-19',
    emailIdA: 'SYN-SW-001',
    emailIdB: 'SYN-SW-039',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Laurel Alley raw sewage overflow vs non-spilling grease trap odor at 620 Sycamore Ave.',
  },
  {
    pairId: 'PAIR-NEG-20',
    emailIdA: 'SYN-PH-001',
    emailIdB: 'SYN-PH-029',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Golden Dragon Buffet outbreak vs vague east-side takeout illness 10 days later with no restaurant match.',
  },
  {
    pairId: 'PAIR-NEG-21',
    emailIdA: 'SYN-PH-011',
    emailIdB: 'SYN-PH-025',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Rats inside Westgate Food Mart vs rats behind 88 Main Street bakery 6 days later.',
  },
  {
    pairId: 'PAIR-NEG-22',
    emailIdA: 'SYN-PH-006',
    emailIdB: 'SYN-PH-028',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Old Foundry Yard black chemical smoke vs vague river-path solvent odor 8 days later.',
  },
  {
    pairId: 'PAIR-NEG-23',
    emailIdA: 'SYN-PH-015',
    emailIdB: 'SYN-PH-038',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: '9th & Alder stagnant lot mosquito outbreak vs backyard birdbaths at 22 Cedar Hill Loop.',
  },
  {
    pairId: 'PAIR-NEG-24',
    emailIdA: 'SYN-PS-001',
    emailIdB: 'SYN-PS-023',
    shouldMatch: false,
    pairType: 'same_dept_different_incident',
    rationale: 'Hawthorne Garage overnight spree vs daytime car window smash at Westgate Shopping Plaza 6 days later.',
  },
  {
    pairId: 'PAIR-NEG-25',
    emailIdA: 'SYN-PS-006',
    emailIdB: 'SYN-PS-033',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Illegal midnight drag racing on River Road vs daytime peaceful rally notice on River Road.',
  },
  {
    pairId: 'PAIR-NEG-26',
    emailIdA: 'SYN-PS-011',
    emailIdB: 'SYN-PS-035',
    shouldMatch: false,
    pairType: 'lexical_overlap_false_match',
    rationale: 'Aggressive dog pack at Oakwood Middle School vs calm abandoned golden retriever at Building 4.',
  },
  {
    pairId: 'PAIR-NEG-27',
    emailIdA: 'SYN-RI-027',
    emailIdB: 'SYN-PS-024',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Same Cloverdale Ave speeding concern, but Roads speed-hump study vs Police radar enforcement patrol.',
  },
  {
    pairId: 'PAIR-NEG-28',
    emailIdA: 'SYN-RI-020',
    emailIdB: 'SYN-PS-031',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Both at 12th St Grant Elementary crosswalk: faded paint maintenance (Roads) vs cars blowing past crossing guard (Police).',
  },
  {
    pairId: 'PAIR-NEG-29',
    emailIdA: 'SYN-WS-031',
    emailIdB: 'SYN-RI-036',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both state ambiguous "Oak Street", but water bubbling leak (Water) vs collapsed stone retaining wall (Roads).',
  },
  {
    pairId: 'PAIR-NEG-30',
    emailIdA: 'SYN-EL-029',
    emailIdB: 'SYN-PS-030',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both state ambiguous "Oak Street", but sagging electric wire (Electricity) vs hit-and-run mirror clip (Police).',
  },
  {
    pairId: 'PAIR-NEG-31',
    emailIdA: 'SYN-WS-032',
    emailIdB: 'SYN-SW-037',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both mention ambiguous "Building 4", but broken meter lid (Water) vs soaked cardboard piles (Sanitation).',
  },
  {
    pairId: 'PAIR-NEG-32',
    emailIdA: 'SYN-EL-030',
    emailIdB: 'SYN-PH-031',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both mention ambiguous "Building 4", but EV charger fault (Electricity) vs pigeon droppings hazard (Public Health).',
  },
  {
    pairId: 'PAIR-NEG-33',
    emailIdA: 'SYN-WS-030',
    emailIdB: 'SYN-SW-029',
    shouldMatch: false,
    pairType: 'ambiguous_location_non_match',
    rationale: 'Both mention ambiguous "main market", but loss of water pressure (Water) vs full recycling igloos (Sanitation).',
  },
  {
    pairId: 'PAIR-NEG-34',
    emailIdA: 'SYN-WS-015',
    emailIdB: 'SYN-PS-040',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Both at Riverbend Park East Gate: sheared hydrant (Water) vs evening loitering/intimidation patrols (Police).',
  },
  {
    pairId: 'PAIR-NEG-35',
    emailIdA: 'SYN-WS-006',
    emailIdB: 'SYN-PH-040',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Both on Maplewood Terrace: rusty tap water (Water) vs food-handler permit renewal (Public Health).',
  },
  {
    pairId: 'PAIR-NEG-36',
    emailIdA: 'SYN-SW-011',
    emailIdB: 'SYN-PS-027',
    shouldMatch: false,
    pairType: 'cross_dept_similar_wording',
    rationale: 'Dumped bulk waste pile cleanup at Mill Creek (Sanitation) vs active trespassing suspect with license plate at 800 Southside (Police).',
  },
  // --- Non-Grievance Distractor Pairs (testing isGrievance + embedding separation) ---
  {
    pairId: 'PAIR-NEG-37',
    emailIdA: 'SYN-WS-006',
    emailIdB: 'SYN-NG-006',
    shouldMatch: false,
    pairType: 'non_grievance_distractor_pair',
    rationale: 'Actual rusty tap water complaint (INC-WS-02) vs commercial water filter spam email sharing identical keywords.',
  },
  {
    pairId: 'PAIR-NEG-38',
    emailIdA: 'SYN-WS-015',
    emailIdB: 'SYN-NG-024',
    shouldMatch: false,
    pairType: 'non_grievance_distractor_pair',
    rationale: 'Active sheared hydrant emergency (INC-WS-04) vs post-repair thank-you email referencing the same Riverbend Park East Gate hydrant.',
  },
  {
    pairId: 'PAIR-NEG-39',
    emailIdA: 'SYN-SW-006',
    emailIdB: 'SYN-NG-021',
    shouldMatch: false,
    pairType: 'non_grievance_distractor_pair',
    rationale: 'Missed residential garbage route (INC-SW-02) vs outbound Thanksgiving trash pickup schedule reminder.',
  },
  {
    pairId: 'PAIR-NEG-40',
    emailIdA: 'SYN-PH-011',
    emailIdB: 'SYN-NG-023',
    shouldMatch: false,
    pairType: 'non_grievance_distractor_pair',
    rationale: 'Westgate Food Mart rodent infestation (INC-PH-03) vs commercial pest-control promo email.',
  },
]);

/**
 * Deterministic ground-truth labels derived from all 264 synthetic records.
 */
export function buildGroundTruthLabels(): GroundTruthLabels {
  const byEmailId: GroundTruthLabels['byEmailId'] = {};
  const clusterMap = new Map<string, string[]>();
  const singletonEmailIds: string[] = [];
  const nonGrievanceEmailIds: string[] = [];

  for (const record of SYNTHETIC_GRIEVANCE_DATASET) {
    byEmailId[record.id] = {
      expectedIsGrievance: record.expectedIsGrievance,
      expectedDepartment: record.expectedDepartment,
      expectedUrgency: record.expectedUrgency,
      expectedPriorityLevel: record.expectedPriorityLevel,
      expectedIncidentId: record.expectedIncidentId,
      belongsToSharedIncident: record.belongsToSharedIncident,
      locationClarity: record.locationClarity,
      testCategory: record.testCategory,
    };

    if (!record.expectedIsGrievance) {
      nonGrievanceEmailIds.push(record.id);
    } else if (record.belongsToSharedIncident && record.expectedIncidentId) {
      const existing = clusterMap.get(record.expectedIncidentId) ?? [];
      existing.push(record.id);
      clusterMap.set(record.expectedIncidentId, existing);
    } else {
      singletonEmailIds.push(record.id);
    }
  }

  const incidentClusters: IncidentClusterGroundTruth[] = Array.from(clusterMap.entries()).map(
    ([incidentId, emailIds]) => {
      const meta = INCIDENT_METADATA[incidentId];
      if (!meta) {
        throw new Error(`Missing incident metadata for ${incidentId}`);
      }
      return {
        incidentId,
        department: meta.department,
        urgency: meta.urgency,
        priorityLevel: urgencyToPriorityLevel(meta.urgency),
        summary: meta.summary,
        canonicalLocation: meta.canonicalLocation,
        emailIds,
      };
    },
  );

  return {
    byEmailId,
    incidentClusters,
    singletonEmailIds,
    nonGrievanceEmailIds,
    semanticMatchPairs: [...SEMANTIC_MATCH_PAIRS],
  };
}

export const GROUND_TRUTH_LABELS: GroundTruthLabels = buildGroundTruthLabels();
