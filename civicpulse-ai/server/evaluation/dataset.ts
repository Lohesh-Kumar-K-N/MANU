import { CIVIC_DEPARTMENTS, CivicDepartment, UrgencyLevel } from '../types.ts';

export interface SyntheticComplaintRecord {
  id: string;
  isSyntheticTest: true;
  expectedIsGrievance: boolean;
  expectedDepartment: CivicDepartment | 'Not a Grievance';
  expectedUrgency: UrgencyLevel | 'Unknown';
  expectedLocation: string;
  expectedIncidentClusterId: string | null;
  subject: string;
  sender: string;
  receivedAt: string;
  bodyText: string;
}

interface IncidentTemplate {
  clusterId: string;
  department: CivicDepartment;
  urgency: UrgencyLevel;
  location: string;
  variants: Array<{ subject: string; body: string; hoursOffset: number }>;
}

const SHARED_INCIDENT_TEMPLATES: IncidentTemplate[] = [
  // Water Supply (3 multi-report incidents = 12)
  {
    clusterId: 'INC_WATER_WARD5',
    department: 'Water Supply',
    urgency: 'High',
    location: 'Ward 5 Bus Stand',
    variants: [
      {
        subject: 'No water supply in our street since yesterday',
        body: 'Respected Sir, there has been zero tap water in our street near Ward 5 Bus Stand since yesterday morning. Families are buying tanker water.',
        hoursOffset: 0,
      },
      {
        subject: 'Water has not come to Ward 5 since yesterday',
        body: 'Municipal water taps in Ward 5 have stayed completely dry for 24 hours. Please inspect the feeder line near the Bus Stand immediately.',
        hoursOffset: 6,
      },
      {
        subject: 'Neighbourhood water pipeline not working',
        body: 'Our neighbourhood main water pipeline around Ward 5 Bus Stand appears shut or ruptured. Not a drop of water since yesterday.',
        hoursOffset: 14,
      },
      {
        subject: 'Several houses near Bus Stand without water',
        body: 'Over twenty households behind the Ward 5 Bus Stand have no municipal drinking water supply since yesterday afternoon.',
        hoursOffset: 22,
      },
    ],
  },
  {
    clusterId: 'INC_WATER_CONTAMINATION_SEC9',
    department: 'Water Supply',
    urgency: 'Critical',
    location: 'Sector 9 Market Road',
    variants: [
      {
        subject: 'Foul smelling muddy water from taps in Sector 9',
        body: 'Since morning, drinking water supplied on Sector 9 Market Road is dark brown and smells like sewage. Children fell ill after using it.',
        hoursOffset: 0,
      },
      {
        subject: 'Urgent sewage mixing with drinking water Sector 9',
        body: 'Contaminated yellow water is coming out of municipal pipes at Sector 9 Market Road. Immediate valve shutoff and testing needed.',
        hoursOffset: 4,
      },
      {
        subject: 'Dirty water supply hazard near Sector 9 Market',
        body: 'All apartments on Sector 9 Market Road are getting foul-smelling muddy tap water today. Looks like a broken sewer cross-connection.',
        hoursOffset: 9,
      },
      {
        subject: 'Unsafe tap water reported by Sector 9 residents',
        body: 'Please send water quality engineers to Sector 9 Market Road. Tap water has visible silt and strong odor since 7 AM.',
        hoursOffset: 12,
      },
    ],
  },
  {
    clusterId: 'INC_WATER_BURST_LAKEVIEW',
    department: 'Water Supply',
    urgency: 'High',
    location: 'Lakeview Avenue',
    variants: [
      {
        subject: 'Major main pipe burst flooding Lakeview Avenue',
        body: 'An underground water main burst outside house 14 on Lakeview Avenue. Thousands of liters are gushing onto the street.',
        hoursOffset: 0,
      },
      {
        subject: 'Water fountain from broken pipe on Lakeview Ave',
        body: 'Roadside water pipeline ruptured on Lakeview Avenue near the bakery, flooding the sidewalk and reducing pressure everywhere.',
        hoursOffset: 2,
      },
      {
        subject: 'Burst municipal water line Lakeview Avenue',
        body: 'Heavy water leakage from a cracked distribution pipe along Lakeview Avenue has been wasting clean water for three hours.',
        hoursOffset: 3,
      },
    ],
  },

  // Roads and Infrastructure (3 multi-report incidents = 11)
  {
    clusterId: 'INC_ROAD_SINKHOLE_NH44',
    department: 'Roads and Infrastructure',
    urgency: 'Critical',
    location: 'Station Road Flyover',
    variants: [
      {
        subject: 'Deep sinkhole opened on Station Road Flyover approach',
        body: 'A 4-foot wide sinkhole collapsed near the north ramp of Station Road Flyover. Two motorcycles already skidded in poor light.',
        hoursOffset: 0,
      },
      {
        subject: 'Road caved in near Station Road Flyover',
        body: 'Asphalt caved in dangerously on the Station Road Flyover approach lane. Needs immediate barricading before a major accident.',
        hoursOffset: 5,
      },
      {
        subject: 'Dangerous crater on Station Road Flyover ramp',
        body: 'Commuters are swerving around a deep collapsed pit on Station Road Flyover. Traffic is backing up and it is unsafe at night.',
        hoursOffset: 11,
      },
      {
        subject: 'Emergency road collapse Station Road Flyover',
        body: 'Please cordon off the north approach to Station Road Flyover; the road surface has sunk over a foot and rebar is exposed.',
        hoursOffset: 18,
      },
    ],
  },
  {
    clusterId: 'INC_ROAD_LIGHTS_OAK',
    department: 'Roads and Infrastructure',
    urgency: 'Medium',
    location: 'Oakwood Circle',
    variants: [
      {
        subject: 'Streetlights completely out at Oakwood Circle',
        body: 'All twelve streetlights around Oakwood Circle have been off for four nights, leaving pedestrian crossings pitch dark.',
        hoursOffset: 0,
      },
      {
        subject: 'No street lighting on Oakwood Circle roundabout',
        body: 'Evening commuters cannot see pedestrians at Oakwood Circle because every pole light along the roundabout is dead.',
        hoursOffset: 24,
      },
      {
        subject: 'Dark intersection at Oakwood Circle needs repair',
        body: 'Requesting replacement of fused LED streetlights on Oakwood Circle; darkness has lasted since Monday.',
        hoursOffset: 48,
      },
    ],
  },
  {
    clusterId: 'INC_ROAD_BRIDGE_RIVER',
    department: 'Roads and Infrastructure',
    urgency: 'High',
    location: 'Old Canal Bridge',
    variants: [
      {
        subject: 'Broken guardrail on Old Canal Bridge',
        body: 'Roughly 15 feet of steel safety railing on Old Canal Bridge tore loose after a truck grazed it. Pedestrians are exposed to the drop.',
        hoursOffset: 0,
      },
      {
        subject: 'Missing parapet railing on Old Canal Bridge',
        body: 'Schoolchildren walk over Old Canal Bridge daily and the east side safety barrier is completely missing. Please repair urgently.',
        hoursOffset: 16,
      },
      {
        subject: 'Hazardous damaged railing Old Canal Bridge',
        body: 'A section of bridge guardrail collapsed on Old Canal Bridge leaving an open edge above the canal.',
        hoursOffset: 28,
      },
    ],
  },

  // Electricity (3 multi-report incidents = 11)
  {
    clusterId: 'INC_ELEC_TRANS_SEC12',
    department: 'Electricity',
    urgency: 'Critical',
    location: 'Sector 12 Substation',
    variants: [
      {
        subject: 'Transformer sparking and loud explosions Sector 12',
        body: 'The pole-mounted transformer beside Sector 12 Substation is shooting blue sparks and dripping hot oil near parked cars.',
        hoursOffset: 0,
      },
      {
        subject: 'Fire risk at sparking transformer Sector 12',
        body: 'Loud arcing noises and smoke are coming from the Sector 12 Substation transformer since 8 PM. Power keeps flickering.',
        hoursOffset: 1,
      },
      {
        subject: 'Burning smell from Sector 12 electric transformer',
        body: 'Urgent fire hazard! Sparks are falling onto dry leaves beneath the Sector 12 Substation transformer.',
        hoursOffset: 2,
      },
      {
        subject: 'Power outage and transformer sparks Sector 12',
        body: 'Our entire block lost electricity right after a loud bang and sparks at the Sector 12 Substation.',
        hoursOffset: 3,
      },
    ],
  },
  {
    clusterId: 'INC_ELEC_WIRE_MAPLE',
    department: 'Electricity',
    urgency: 'Critical',
    location: 'Maple Street Lane 3',
    variants: [
      {
        subject: 'Live electrical wire snapped on Maple Street Lane 3',
        body: 'A tree branch snapped an overhead power cable on Maple Street Lane 3. The live wire is lying across the wet pavement.',
        hoursOffset: 0,
      },
      {
        subject: 'Downed power line blocking Maple Street Lane 3',
        body: 'Stay away alert: an active electrical cable fell onto the road in Maple Street Lane 3 after the gusty wind.',
        hoursOffset: 1,
      },
      {
        subject: 'Fallen electric cable hazard Maple Street Lane 3',
        body: 'A snapped overhead wire is resting on a metal gate at Maple Street Lane 3. Need emergency line crew to cut power.',
        hoursOffset: 2,
      },
    ],
  },
  {
    clusterId: 'INC_ELEC_FLUCT_WARD8',
    department: 'Electricity',
    urgency: 'High',
    location: 'Ward 8 Housing Board',
    variants: [
      {
        subject: 'Severe high voltage surges damaging appliances Ward 8',
        body: 'Voltage in Ward 8 Housing Board spiked above 290V twice tonight, burning out refrigerators and chargers.',
        hoursOffset: 0,
      },
      {
        subject: 'Voltage fluctuation frying electronics Ward 8 Housing Board',
        body: 'Multiple homes in Ward 8 Housing Board experienced dangerous over-voltage surges and flickering lights since evening.',
        hoursOffset: 5,
      },
      {
        subject: 'Unstable power supply in Ward 8 Housing Board',
        body: 'Lights keep brightening violently and tripping breakers across Ward 8 Housing Board; please check neutral earthing.',
        hoursOffset: 10,
      },
    ],
  },

  // Sanitation and Waste Management (3 multi-report incidents = 10)
  {
    clusterId: 'INC_SAN_WASTE_MARKET',
    department: 'Sanitation and Waste Management',
    urgency: 'High',
    location: 'Central Vegetable Market',
    variants: [
      {
        subject: 'Uncollected rotting garbage heap at Central Vegetable Market',
        body: 'Garbage trucks have skipped Central Vegetable Market for 6 days. Rotting produce is blocking half the road and attracting stray dogs.',
        hoursOffset: 0,
      },
      {
        subject: 'Overflowing dumpsters behind Central Vegetable Market',
        body: 'Stench from uncollected organic waste at Central Vegetable Market is unbearable for nearby shops and clinics.',
        hoursOffset: 24,
      },
      {
        subject: 'Sanitation truck missed Central Vegetable Market again',
        body: 'Mounds of decaying waste have piled up around the Central Vegetable Market bins for almost a week.',
        hoursOffset: 50,
      },
      {
        subject: 'Severe waste buildup near Central Vegetable Market',
        body: 'Urgent cleanup needed at Central Vegetable Market; leachate from uncollected garbage is flowing into storm drains.',
        hoursOffset: 62,
      },
    ],
  },
  {
    clusterId: 'INC_SAN_DRAIN_GREEN',
    department: 'Sanitation and Waste Management',
    urgency: 'High',
    location: 'Green Park Colony',
    variants: [
      {
        subject: 'Blocked sewer overflowing into Green Park Colony',
        body: 'The main manhole in Green Park Colony is choked and raw sewage is flooding the residential walkway.',
        hoursOffset: 0,
      },
      {
        subject: 'Sewage backup on streets of Green Park Colony',
        body: 'Black wastewater is overflowing from storm drains throughout Green Park Colony since yesterday.',
        hoursOffset: 14,
      },
      {
        subject: 'Need jetting machine for clogged sewer Green Park Colony',
        body: 'Foul sewage water has pooled outside houses 20 to 35 in Green Park Colony due to a blocked manhole.',
        hoursOffset: 26,
      },
    ],
  },
  {
    clusterId: 'INC_SAN_MEDWASTE_HILL',
    department: 'Sanitation and Waste Management',
    urgency: 'Critical',
    location: 'Hilltop Quarry Road',
    variants: [
      {
        subject: 'Illegal biomedical waste dumped on Hilltop Quarry Road',
        body: 'Used syringes, blood vials, and yellow biohazard bags were illegally dumped beside Hilltop Quarry Road near the school bus stop.',
        hoursOffset: 0,
      },
      {
        subject: 'Hazardous hospital trash found along Hilltop Quarry Road',
        body: 'Dozens of open biomedical waste bags containing needles are scattered at Hilltop Quarry Road. Immediate hazmat clearance needed.',
        hoursOffset: 4,
      },
      {
        subject: 'Biohazard dumping incident Hilltop Quarry Road',
        body: 'Someone unloaded medical sharps and clinical trash on the roadside at Hilltop Quarry Road overnight.',
        hoursOffset: 8,
      },
    ],
  },

  // Public Health (3 multi-report incidents = 10)
  {
    clusterId: 'INC_HEALTH_DENGUE_EAST',
    department: 'Public Health',
    urgency: 'Critical',
    location: 'East Riverside Settlement',
    variants: [
      {
        subject: 'Spike in dengue fever cases East Riverside Settlement',
        body: 'Fourteen residents in East Riverside Settlement tested positive for dengue this week due to stagnant water in open ditches.',
        hoursOffset: 0,
      },
      {
        subject: 'Urgent fogging needed for mosquito outbreak East Riverside',
        body: 'High fever cases and heavy mosquito breeding in stagnant pools across East Riverside Settlement; hospitals are seeing multiple admissions.',
        hoursOffset: 20,
      },
      {
        subject: 'Dengue cluster reported in East Riverside Settlement',
        body: 'Community clinic in East Riverside Settlement is overwhelmed with suspected dengue patients. Please send vector control and larvicide teams.',
        hoursOffset: 42,
      },
      {
        subject: 'Mosquito breeding and fever outbreak East Riverside',
        body: 'Residents of East Riverside Settlement request immediate anti-larval spraying and stagnant water drainage.',
        hoursOffset: 56,
      },
    ],
  },
  {
    clusterId: 'INC_HEALTH_FOOD_FAIR',
    department: 'Public Health',
    urgency: 'High',
    location: 'Civic Fairground Stall Row',
    variants: [
      {
        subject: 'Food poisoning cases from stalls at Civic Fairground',
        body: 'Seven people from our group developed severe vomiting after eating contaminated food at Civic Fairground Stall Row last night.',
        hoursOffset: 0,
      },
      {
        subject: 'Unsafe spoiled food sold at Civic Fairground Stall Row',
        body: 'Food safety inspection urgently needed at Civic Fairground Stall Row; multiple visitors were hospitalized with acute gastroenteritis.',
        hoursOffset: 8,
      },
      {
        subject: 'Suspected foodborne illness outbreak Civic Fairground',
        body: 'Our family suffered severe stomach cramps and fever after consuming dairy drinks at Civic Fairground Stall Row.',
        hoursOffset: 15,
      },
    ],
  },
  {
    clusterId: 'INC_HEALTH_STRAY_DOG_WEST',
    department: 'Public Health',
    urgency: 'High',
    location: 'Westgate Primary School',
    variants: [
      {
        subject: 'Rabies concern after dog bites near Westgate Primary School',
        body: 'An aggressive stray dog bit two children outside Westgate Primary School gate this morning. Immediate animal control and vaccine camp needed.',
        hoursOffset: 0,
      },
      {
        subject: 'Aggressive stray pack attacking pedestrians Westgate School',
        body: 'Parents are terrified to drop kids at Westgate Primary School after three dog-bite incidents in two days.',
        hoursOffset: 18,
      },
      {
        subject: 'Urgent animal health response Westgate Primary School',
        body: 'Please capture and vaccinate/quarantine the rabid-acting stray dog roaming outside Westgate Primary School.',
        hoursOffset: 24,
      },
    ],
  },

  // Police and Public Safety (3 multi-report incidents = 10)
  {
    clusterId: 'INC_POLICE_SIGNAL_RING',
    department: 'Police and Public Safety',
    urgency: 'Critical',
    location: 'Outer Ring Junction',
    variants: [
      {
        subject: 'Traffic lights dead and collision risk at Outer Ring Junction',
        body: 'All four traffic signals at Outer Ring Junction failed during rush hour; trucks are gridlocked and two near-collisions occurred.',
        hoursOffset: 0,
      },
      {
        subject: 'Need traffic police immediately at Outer Ring Junction',
        body: 'Signal controller box is dark at Outer Ring Junction causing chaotic crossing and dangerous speeding.',
        hoursOffset: 1,
      },
      {
        subject: 'Major traffic hazard Outer Ring Junction signal outage',
        body: 'Ambulances were delayed at Outer Ring Junction because traffic lights are off and no officer is directing vehicles.',
        hoursOffset: 2,
      },
      {
        subject: 'Uncontrolled intersection Outer Ring Junction',
        body: 'Please deploy traffic constables to Outer Ring Junction immediately; signals have been dead for two hours.',
        hoursOffset: 3,
      },
    ],
  },
  {
    clusterId: 'INC_POLICE_THEFT_SUBWAY',
    department: 'Police and Public Safety',
    urgency: 'High',
    location: 'Central Metro Underpass',
    variants: [
      {
        subject: 'Chain snatching incidents inside Central Metro Underpass',
        body: 'Two evening commuters had phones and bags snatched inside the poorly patrolled Central Metro Underpass this week.',
        hoursOffset: 0,
      },
      {
        subject: 'Request police patrol at Central Metro Underpass',
        body: 'Several mugging attempts reported after 8 PM in Central Metro Underpass; CCTV cameras look disconnected.',
        hoursOffset: 30,
      },
      {
        subject: 'Safety threat for pedestrians in Central Metro Underpass',
        body: 'Commuters feel unsafe walking through Central Metro Underpass after dark due to repeated robbery incidents.',
        hoursOffset: 54,
      },
    ],
  },
  {
    clusterId: 'INC_POLICE_RACING_COAST',
    department: 'Police and Public Safety',
    urgency: 'High',
    location: 'Harbor Promenade Stretch',
    variants: [
      {
        subject: 'Illegal midnight drag racing on Harbor Promenade Stretch',
        body: 'Modified cars and bikes race at lethal speeds along Harbor Promenade Stretch every night after midnight.',
        hoursOffset: 0,
      },
      {
        subject: 'Reckless night street racing Harbor Promenade',
        body: 'High-speed street racers nearly struck joggers on Harbor Promenade Stretch early morning. Please set up night checkpoints.',
        hoursOffset: 24,
      },
      {
        subject: 'Noise and road safety threat Harbor Promenade Stretch',
        body: 'Residents along Harbor Promenade Stretch cannot sleep due to illegal bike racing and loud exhausts at 1 AM.',
        hoursOffset: 48,
      },
    ],
  },
];

interface StandaloneBlueprint {
  department: CivicDepartment;
  urgency: UrgencyLevel;
  location: string;
  subject: string;
  body: string;
}

const STANDALONE_TEMPLATES: StandaloneBlueprint[] = [
  // Water Supply standalones (24 more to reach 36 per dept when combined with 12 clustered)
  { department: 'Water Supply', urgency: 'Low', location: 'Ward 11 Birch Lane', subject: 'Slow drip from municipal water meter Ward 11', body: 'A minor water meter gasket leak outside Birch Lane house 8 in Ward 11 has been dripping slowly.' },
  { department: 'Water Supply', urgency: 'Medium', location: 'Ward 14 Tulip Court', subject: 'Low morning water pressure in Ward 14', body: 'Upper floor flats in Ward 14 Tulip Court receive weak water pressure between 6 AM and 8 AM.' },
  { department: 'Water Supply', urgency: 'High', location: 'North Industrial Estate', subject: 'Broken hydrant gushing water North Industrial Estate', body: 'A vehicle knocked off a fire hydrant in North Industrial Estate Block C, flooding the service lane.' },
  { department: 'Water Supply', urgency: 'Low', location: 'Ward 2 Elm Street', subject: 'Missing valve cover on Ward 2 sidewalk', body: 'The cast-iron cover over a small water shutoff pit on Ward 2 Elm Street is missing.' },
  { department: 'Water Supply', urgency: 'Medium', location: 'Sunset Heights Phase 2', subject: 'Irregular water supply schedule Sunset Heights', body: 'Water timing in Sunset Heights Phase 2 has shifted unpredictably for the last five days.' },
  { department: 'Water Supply', urgency: 'High', location: 'Ward 19 Bridge Road', subject: 'Rusty discolored water in Ward 19', body: 'Residents on Ward 19 Bridge Road noticed metallic taste and rust sediment in tap water today.' },
  { department: 'Water Supply', urgency: 'Low', location: 'Unknown', subject: 'Billing inquiry regarding municipal water meter', body: 'Our water bill doubled this month without higher consumption. Please inspect meter reading accuracy.' },
  { department: 'Water Supply', urgency: 'Medium', location: 'Pine Grove Ward 3', subject: 'Public drinking fountain broken in Pine Grove Park', body: 'The drinking water tap at Pine Grove Park in Ward 3 runs continuously because the push valve jammed.' },
  { department: 'Water Supply', urgency: 'High', location: 'Ward 22 Hospital Annex', subject: 'Zero pressure at Ward 22 maternity clinic tank', body: 'The municipal feeder line serving Ward 22 Hospital Annex failed to fill the overhead tank today.' },
  { department: 'Water Supply', urgency: 'Low', location: 'Cedar Avenue', subject: 'Request to flush dead-end water main Cedar Ave', body: 'Stagnant water collects at the dead-end pipe on Cedar Avenue; periodic flushing requested.' },
  { department: 'Water Supply', urgency: 'Medium', location: 'Ward 17 Ferry Ghat', subject: 'Leaking overhead tank overflow Ward 17', body: 'The municipal water tower at Ward 17 Ferry Ghat overflows for an hour every night.' },
  { department: 'Water Supply', urgency: 'Low', location: 'Orchard Lane', subject: 'Water meter box lid cracked on Orchard Lane', body: 'A plastic water meter cover cracked under a parked scooter on Orchard Lane.' },

  // Roads and Infrastructure standalones
  { department: 'Roads and Infrastructure', urgency: 'Low', location: 'Ward 4 Library Lane', subject: 'Faded zebra crossing paint near Ward 4 Library', body: 'Crosswalk stripes outside Ward 4 Public Library have faded completely and need repainting.' },
  { department: 'Roads and Infrastructure', urgency: 'Medium', location: 'Parkview Boulevard', subject: 'Potholes slowing traffic on Parkview Boulevard', body: 'Four medium-sized potholes near the bus bay on Parkview Boulevard are damaging car suspensions.' },
  { department: 'Roads and Infrastructure', urgency: 'High', location: 'Ward 16 School Road', subject: 'Fallen tree blocking Ward 16 School Road', body: 'An old banyan limb fell across Ward 16 School Road blocking both lanes near the primary gate.' },
  { department: 'Roads and Infrastructure', urgency: 'Low', location: 'Silver Oak Park', subject: 'Uneven paving stones on Silver Oak Park footpath', body: 'Tree roots lifted several concrete tiles on the jogging path in Silver Oak Park.' },
  { department: 'Roads and Infrastructure', urgency: 'Medium', location: 'South Bypass Exit 3', subject: 'Damaged directional signage at South Bypass Exit 3', body: 'The overhead highway direction board at South Bypass Exit 3 is bent and unreadable.' },
  { department: 'Roads and Infrastructure', urgency: 'High', location: 'Ward 21 Railway Crossing', subject: 'Exposed iron rod sticking out of Ward 21 culvert', body: 'A sharp rebar rod protrudes from a broken storm culvert slab at Ward 21 Railway Crossing.' },
  { department: 'Roads and Infrastructure', urgency: 'Low', location: 'Unknown', subject: 'Request for speed bump near residential gate', body: 'Cars speed down our narrow residential lane; residents request a painted speed humps evaluation.' },
  { department: 'Roads and Infrastructure', urgency: 'Medium', location: 'Amber Terrace', subject: 'Waterlogging due to tilted road camber Amber Terrace', body: 'Rainwater pools ankle-deep outside Amber Terrace shops because the side gutter sits higher than the road.' },
  { department: 'Roads and Infrastructure', urgency: 'Low', location: 'Ward 12 Town Hall', subject: 'Broken handrail on Town Hall steps', body: 'One bracket on the public concrete staircase at Ward 12 Town Hall came loose.' },
  { department: 'Roads and Infrastructure', urgency: 'Medium', location: 'Lotus Pond Road', subject: 'Missing manhole cover on pedestrian shoulder Lotus Pond', body: 'A storm drain cover near Lotus Pond Road bus stop is missing; residents placed a branch as warning.' },
  { department: 'Roads and Infrastructure', urgency: 'High', location: 'East Hill Hairpin Bend', subject: 'Rockslide debris narrowing East Hill road', body: 'Loose boulders tumbled onto East Hill Hairpin Bend after rain, leaving only half a lane open.' },
  { department: 'Roads and Infrastructure', urgency: 'Low', location: 'Ward 6 Post Office', subject: 'Bollards knocked down outside Ward 6 Post Office', body: 'Two yellow sidewalk bollards outside Ward 6 Post Office were bent by a delivery van.' },

  // Electricity standalones
  { department: 'Electricity', urgency: 'Low', location: 'Ward 10 Garden Alley', subject: 'Leaning wooden utility pole in Ward 10', body: 'An old secondary service pole in Ward 10 Garden Alley tilts slightly at 15 degrees.' },
  { department: 'Electricity', urgency: 'Medium', location: 'Crescent Villas', subject: 'Frequent 20-minute power cuts in Crescent Villas', body: 'Power trips every afternoon between 2 PM and 4 PM in Crescent Villas for the past four days.' },
  { department: 'Electricity', urgency: 'High', location: 'Ward 15 Dialysis Center', subject: 'Phase failure at Ward 15 Dialysis Center feeder', body: 'One phase of the three-phase supply to Ward 15 Dialysis Center dropped, forcing backup generator use.' },
  { department: 'Electricity', urgency: 'Low', location: 'Unknown', subject: 'Damaged meter box door on exterior wall', body: 'The hinged metal door on our building service meter cabinet will not latch properly.' },
  { department: 'Electricity', urgency: 'Medium', location: 'Ward 7 Weaver Colony', subject: 'Low voltage dimming bulbs in Ward 7 Weaver Colony', body: 'Evening voltage drops below 165V in Ward 7 Weaver Colony, stopping water pumps from starting.' },
  { department: 'Electricity', urgency: 'High', location: 'Banyan Chowk', subject: 'Open junction box with exposed busbars Banyan Chowk', body: 'The feeder pillar box at Banyan Chowk has its door missing, exposing live copper terminals at child height.' },
  { department: 'Electricity', urgency: 'Low', location: 'Rosewood Lane', subject: 'Tree branches touching insulated drop wire Rosewood Lane', body: 'Mango tree twigs are rubbing against our house service cable on Rosewood Lane.' },
  { department: 'Electricity', urgency: 'Medium', location: 'Ward 18 Tech Park Road', subject: 'Park perimeter floodlights flickering Ward 18', body: 'Three high-mast stadium lights along Ward 18 Tech Park Road strobe continuously at night.' },
  { department: 'Electricity', urgency: 'High', location: 'Old Mill Crossing', subject: 'Transformer oil leak staining ground Old Mill Crossing', body: 'Oil is steadily dripping from the pole transformer at Old Mill Crossing.' },
  { department: 'Electricity', urgency: 'Low', location: 'Ward 1 Civic Center', subject: 'Timer switch off on Civic Center sign lighting', body: 'Exterior walkway lights at Ward 1 Civic Center stay on during daylight hours.' },
  { department: 'Electricity', urgency: 'Medium', location: 'Meadows Block D', subject: 'Loose overhead neutral wire causing sparks in wind', body: 'Whenever wind blows in Meadows Block D, the slack span wire flashes briefly near pole 44.' },
  { department: 'Electricity', urgency: 'Low', location: 'Pearl Street', subject: 'Request to relocate slack communication/power bundle', body: 'A tangled bundle of utility cables hangs below 10 feet across Pearl Street entrance.' },

  // Sanitation and Waste Management standalones
  { department: 'Sanitation and Waste Management', urgency: 'Low', location: 'Ward 13 Heritage Square', subject: 'Public litter bins overflowing at Heritage Square', body: 'Weekend visitors filled all six pedestrian trash cans in Ward 13 Heritage Square.' },
  { department: 'Sanitation and Waste Management', urgency: 'Medium', location: 'Riverbank Promenade', subject: 'Dead animal carcass on Riverbank Promenade', body: 'A dead stray cow has been lying near the south end of Riverbank Promenade since morning.' },
  { department: 'Sanitation and Waste Management', urgency: 'High', location: 'Ward 20 Slaughterhouse Lane', subject: 'Blood and offal washed into open drain Ward 20', body: 'Butcher waste is being dumped directly into open storm drains on Ward 20 Slaughterhouse Lane.' },
  { department: 'Sanitation and Waste Management', urgency: 'Low', location: 'Unknown', subject: 'Request for new compost bin in community garden', body: 'Our neighborhood association requests two municipal green-waste bins for weekend leaf collection.' },
  { department: 'Sanitation and Waste Management', urgency: 'Medium', location: 'Beacon Hill Flats', subject: 'Door-to-door waste cart skipping Beacon Hill Flats', body: 'Segregated dry waste has not been picked up from Beacon Hill Flats since Thursday.' },
  { department: 'Sanitation and Waste Management', urgency: 'High', location: 'Ward 11 Bus Depot', subject: 'Public toilet block unusable at Ward 11 Bus Depot', body: 'All toilets at Ward 11 Bus Depot are choked with no flushing water, creating severe odor and hygiene issues.' },
  { department: 'Sanitation and Waste Management', urgency: 'Low', location: 'Kestrel Lane', subject: 'Construction rubble dumped on Kestrel Lane shoulder', body: 'Someone left ten sacks of broken concrete tiles beside Kestrel Lane park wall.' },
  { department: 'Sanitation and Waste Management', urgency: 'Medium', location: 'Ward 9 Canal Bank', subject: 'Floating plastic blocking Ward 9 canal sluice', body: 'Thick mats of plastic bottles and bags have jammed the Ward 9 canal grate.' },
  { department: 'Sanitation and Waste Management', urgency: 'High', location: 'Industrial Area Phase 1', subject: 'Burning plastic trash smoke choking Phase 1 residents', body: 'Someone sets industrial scrap and plastic pallets on fire every evening in Industrial Area Phase 1.' },
  { department: 'Sanitation and Waste Management', urgency: 'Low', location: 'Ward 2 Temple Street', subject: 'Sweeper absent on Ward 2 Temple Street', body: 'Dry leaves and dust have accumulated along Ward 2 Temple Street gutters this week.' },
  { department: 'Sanitation and Waste Management', urgency: 'Medium', location: 'Sunflower Apartments', subject: 'Cracked garbage skip leaking liquid Sunflower Apts', body: 'The rusted community metal dumpster outside Sunflower Apartments leaks foul water onto the road.' },
  { department: 'Sanitation and Waste Management', urgency: 'Low', location: 'Ward 6 Station Plaza', subject: 'Graffiti and stickers defacing public waste kiosks', body: 'Several recycling kiosks at Ward 6 Station Plaza need cleaning and label replacement.' },

  // Public Health standalones
  { department: 'Public Health', urgency: 'Low', location: 'Ward 15 Community Clinic', subject: 'Request for seasonal flu awareness pamphlets', body: 'Community volunteers at Ward 15 Clinic request municipal health posters for senior citizens.' },
  { department: 'Public Health', urgency: 'Medium', location: 'Ward 12 Foundry Road', subject: 'Heavy diesel exhaust and dust near Ward 12 School', body: 'Idling stone-crusher trucks on Ward 12 Foundry Road are causing coughing fits among students.' },
  { department: 'Public Health', urgency: 'High', location: 'Harbor Fish Market', subject: 'Rotting ice-free seafood sold at Harbor Fish Market', body: 'Inspectors needed at Harbor Fish Market where spoiled fish without cold storage is being sold in warm weather.' },
  { department: 'Public Health', urgency: 'Low', location: 'Unknown', subject: 'Inquiry about municipal vaccination clinic hours', body: 'Could you share weekend opening hours for the city immunization center?' },
  { department: 'Public Health', urgency: 'Medium', location: 'Ward 18 Marshland', subject: 'Rat infestation around Ward 18 grain godown', body: 'Large rodent burrows have spread from the Ward 18 warehouse into neighboring kitchens.' },
  { department: 'Public Health', urgency: 'Critical', location: 'Chemical Dye Unit Ward 23', subject: 'Irritating ammonia fumes leaking in Ward 23', body: 'Sharp chemical fumes from an unlicensed unit in Ward 23 caused eye burning and nausea in twenty nearby homes.' },
  { department: 'Public Health', urgency: 'Low', location: 'Parkside Pharmacy', subject: 'Expired OTC medicines found in street bin', body: 'A carton of expired syrup bottles was discarded in an open bin behind Parkside Pharmacy.' },
  { department: 'Public Health', urgency: 'Medium', location: 'Ward 4 Hostel', subject: 'Chlorine smell and skin rash at Ward 4 swimming pool', body: 'Swimmers at the Ward 4 municipal pool reported eye irritation and rashes after chemical dosing.' },
  { department: 'Public Health', urgency: 'High', location: 'Old Mill Quarters', subject: 'Cluster of jaundice cases in Old Mill Quarters', body: 'Six residents in Old Mill Quarters developed jaundice over ten days; drinking borewell needs testing.' },
  { department: 'Public Health', urgency: 'Low', location: 'Ward 7 Bakery Row', subject: 'Unscreened open sweets attracting flies Ward 7', body: 'Roadside sweet vendors on Ward 7 Bakery Row keep trays uncovered next to open traffic.' },
  { department: 'Public Health', urgency: 'Medium', location: 'Bamboo Colony', subject: 'Stagnant construction pit breeding mosquitoes Bamboo Colony', body: 'An abandoned basement excavation in Bamboo Colony holds green rainwater full of mosquito larvae.' },
  { department: 'Public Health', urgency: 'High', location: 'Ward 10 Maternity Ward', subject: 'AC and ventilation failure at Ward 10 health center', body: 'The municipal health center maternity room in Ward 10 has had zero ventilation for 36 hours.' },

  // Police and Public Safety standalones
  { department: 'Police and Public Safety', urgency: 'Low', location: 'Ward 3 Park Gate', subject: 'Parking violation blocking Ward 3 residential driveway', body: 'Commercial vans routinely park across the fire lane outside Ward 3 Park Gate.' },
  { department: 'Police and Public Safety', urgency: 'Medium', location: 'University Avenue', subject: 'Loud late-night DJ music past midnight University Ave', body: 'An outdoor banquet hall on University Avenue blasts heavy bass until 2 AM on weekdays.' },
  { department: 'Police and Public Safety', urgency: 'High', location: 'Ward 19 ATM Kiosk', subject: 'Suspicious tampering on Ward 19 ATM card slot', body: 'Citizens noticed a loose plastic skimmer-like attachment on the Ward 19 High Street ATM kiosk.' },
  { department: 'Police and Public Safety', urgency: 'Low', location: 'Unknown', subject: 'Request for lost property report status', body: 'Checking on the acknowledgement copy for a lost wallet diary filed last Tuesday.' },
  { department: 'Police and Public Safety', urgency: 'Medium', location: 'School Zone Ward 11', subject: 'Cars ignoring 20 km/h limit outside Ward 11 school', body: 'Drivers speed past the pedestrian crossing at Ward 11 Middle School during dismissal at 3 PM.' },
  { department: 'Police and Public Safety', urgency: 'Critical', location: 'Riverfront Timber Yard', subject: 'Arson threat and smoke near Riverfront Timber Yard', body: 'Unknown persons set dry brush alight beside stacked lumber at Riverfront Timber Yard; flames rising fast.' },
  { department: 'Police and Public Safety', urgency: 'Low', location: 'Ward 5 Post Box', subject: 'Abandoned rusted car occupying Ward 5 street bay', body: 'An unclaimed car with flat tires has sat unmoved at Ward 5 Post Box corner for three months.' },
  { department: 'Police and Public Safety', urgency: 'Medium', location: 'West Bus Terminus', subject: 'Unlicensed touts harassing passengers West Bus Terminus', body: 'Aggressive ticket touts block commuters and demand extra fees at West Bus Terminus entrance.' },
  { department: 'Police and Public Safety', urgency: 'High', location: 'Ward 14 Jewelry Market', subject: 'Broken street CCTV pole at Ward 14 Jewelry Market', body: 'Two municipal surveillance cameras covering Ward 14 Jewelry Market were knocked offline last night.' },
  { department: 'Police and Public Safety', urgency: 'Low', location: 'Gardenia Enclave', subject: 'Gate security verification request Gardenia Enclave', body: 'Residents ask for routine beat constable sign-in visits at Gardenia Enclave.' },
  { department: 'Police and Public Safety', urgency: 'Medium', location: 'North Bridge Footpath', subject: 'Open alcohol consumption intimidating walkers North Bridge', body: 'Groups gather nightly to drink and break bottles on North Bridge pedestrian stairs.' },
  { department: 'Police and Public Safety', urgency: 'High', location: 'Ward 20 Warehouse Gate', subject: 'Attempted break-in reported at Ward 20 community store', body: 'Padlocks were found cut on the Ward 20 cooperative store shutter at 5 AM; patrolling requested.' },
];

const NON_GRIEVANCE_EMAILS: Array<{ subject: string; sender: string; body: string }> = [
  { subject: 'Your Monthly Cloud Storage Receipt #INV-8841', sender: 'billing@cloudstorage.example', body: 'Thank you for your payment of $1.99. Download your PDF invoice inside your account.' },
  { subject: 'Weekly Municipal Employee HR Newsletter', sender: 'hr-digest@civic.example', body: 'Reminders for Q4 wellness workshops, annual leave rollover dates, and cafeteria menu updates.' },
  { subject: 'One-Time Verification Code: 482910', sender: 'noreply@portal.example', body: 'Use code 482910 within 10 minutes to confirm your login session. Never share this code.' },
  { subject: '50% Off Office Stationery Sale Ends Tonight!', sender: 'promo@supplies.example', body: 'Stock up on A4 paper, pens, and binders with free shipping on orders over $49.' },
  { subject: 'Team Lunch Poll for Friday', sender: 'colleague@civic.example', body: 'Hey everyone, vote in the spreadsheet whether you prefer sandwiches or rice bowls for Friday lunch.' },
  { subject: 'Your Parcel Has Been Delivered', sender: 'tracking@parcel.example', body: 'Package #992014 was left at the front reception desk at 11:14 AM.' },
  { subject: 'Webinar Invite: Modern Urban Planning 2027', sender: 'events@urbaninstitute.example', body: 'Join our free 60-minute online panel on transit-oriented zoning next Thursday.' },
  { subject: 'Automatic Out of Office Reply', sender: 'supervisor@civic.example', body: 'I am attending the regional conference until Wednesday and will have limited email access.' },
];

export function generateSyntheticDataset(): SyntheticComplaintRecord[] {
  const records: SyntheticComplaintRecord[] = [];
  const baseTime = Date.parse('2026-12-01T08:00:00.000Z');
  let counter = 1;

  // 1. Add all shared multi-report incidents (64 records across 18 clusters)
  for (const tpl of SHARED_INCIDENT_TEMPLATES) {
    for (const v of tpl.variants) {
      const id = `SYN-${String(counter).padStart(3, '0')}`;
      records.push({
        id,
        isSyntheticTest: true,
        expectedIsGrievance: true,
        expectedDepartment: tpl.department,
        expectedUrgency: tpl.urgency,
        expectedLocation: tpl.location,
        expectedIncidentClusterId: tpl.clusterId,
        subject: v.subject,
        sender: `citizen.${counter}@example.org`,
        receivedAt: new Date(baseTime + (counter * 3 + v.hoursOffset) * 3600 * 1000).toISOString(),
        bodyText: v.body,
      });
      counter += 1;
    }
  }

  // 2. Add standalone singletons & realistic paraphrases across all 6 departments
  // Repeat & vary dates across 2 cycles so we exceed 200+ citizen grievances (64 + 144 = 208) + 24 non-grievances = 232 total!
  for (let cycle = 0; cycle < 2; cycle += 1) {
    for (const st of STANDALONE_TEMPLATES) {
      const id = `SYN-${String(counter).padStart(3, '0')}`;
      const suffix = cycle === 1 ? ' (Follow-up citizen report from adjacent lane)' : '';
      const wardShift = cycle === 1 && st.location !== 'Unknown' ? `${st.location} East` : st.location;
      records.push({
        id,
        isSyntheticTest: true,
        expectedIsGrievance: true,
        expectedDepartment: st.department,
        expectedUrgency: st.urgency,
        expectedLocation: wardShift,
        expectedIncidentClusterId: null,
        subject: cycle === 1 ? `Update: ${st.subject}` : st.subject,
        sender: `resident.${counter}@example.net`,
        receivedAt: new Date(baseTime + (counter * 5 + cycle * 720) * 3600 * 1000).toISOString(),
        bodyText: `${st.body}${suffix}`,
      });
      counter += 1;
    }
  }

  // 3. Add 24 non-grievance distractors (3 cycles of 8 templates) -> total 232 records
  for (let cycle = 0; cycle < 3; cycle += 1) {
    for (const ng of NON_GRIEVANCE_EMAILS) {
      const id = `SYN-${String(counter).padStart(3, '0')}`;
      records.push({
        id,
        isSyntheticTest: true,
        expectedIsGrievance: false,
        expectedDepartment: 'Not a Grievance',
        expectedUrgency: 'Unknown',
        expectedLocation: 'Unknown',
        expectedIncidentClusterId: null,
        subject: cycle > 0 ? `${ng.subject} (${cycle + 1})` : ng.subject,
        sender: ng.sender,
        receivedAt: new Date(baseTime + counter * 2 * 3600 * 1000).toISOString(),
        bodyText: ng.body,
      });
      counter += 1;
    }
  }

  return records;
}

export function getSyntheticDatasetStats(records: SyntheticComplaintRecord[]) {
  const byDepartment: Record<string, number> = {};
  const byUrgency: Record<string, number> = {};
  const clusterSet = new Set<string>();
  let grievances = 0;
  let nonGrievances = 0;

  for (const r of records) {
    byDepartment[r.expectedDepartment] = (byDepartment[r.expectedDepartment] || 0) + 1;
    byUrgency[r.expectedUrgency] = (byUrgency[r.expectedUrgency] || 0) + 1;
    if (r.expectedIsGrievance) grievances += 1;
    else nonGrievances += 1;
    if (r.expectedIncidentClusterId) clusterSet.add(r.expectedIncidentClusterId);
  }

  return {
    totalRecords: records.length,
    grievances,
    nonGrievances,
    sharedClusters: clusterSet.size,
    departmentsCovered: CIVIC_DEPARTMENTS.length,
    byDepartment,
    byUrgency,
  };
}
