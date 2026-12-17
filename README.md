# CivicPulse AI

**Collective Grievance Intelligence for citizen grievance triage**

CivicPulse AI is a multi-user grievance-intelligence application concept for authorized grievance officers. It is designed to turn incoming citizen complaint emails into structured, reviewable cases, identify potentially related reports, and help officers understand the scale and urgency of a civic incident.

> **Project status:** Hackathon MVP in development. This README distinguishes implemented code from setup-dependent and not-yet-integrated work. Do not treat a feature as production-ready merely because its UI or API route exists.

## Problem

Citizens may report the same underlying civic problem using different words and at different times. Reviewing every email independently can hide the scale of an incident and create repetitive work for grievance officers.

CivicPulse AI aims to:
- ingest complaint emails from an officer-authorized Gmail account;
- identify whether an email is an actionable grievance;
- classify the relevant civic department and urgency;
- summarize the complaint and extract available location details;
- identify potentially related reports using semantic and contextual signals;
- group candidate reports into proposed incidents; and
- keep an officer in control of confirmation and forwarding.

## Core differentiator: Collective Grievance Intelligence

The system is intended to move beyond simple text-duplicate detection. It compares complaint meaning alongside available context such as department, location, and reporting time to propose groups of reports that may describe one underlying incident.

A similarity score is not proof that two reports concern the same real-world event. Proposed groups require human review. Officers should be able to confirm a group, separate reports, or dismiss an incorrect suggestion.

## Supported departments

1. Water Supply
2. Roads and Infrastructure
3. Electricity
4. Sanitation and Waste Management
5. Public Health
6. Police and Public Safety

Urgency labels used by the project are **Critical**, **High**, **Medium**, and **Low**.

## Current application technology

The application archive contains:

- React 19 and TypeScript
- Vite
- Node.js and Express
- Firebase Authentication
- Cloud Firestore
- Google Gmail API integration
- Google Gemini API through `@google/genai`
- Server-side complaint analysis, embeddings, and contextual clustering

The backend exposes API routes for health checks, Gmail profile/synchronization/sending, AI analysis, incident clustering, and synthetic evaluation. The existence of a route in source code does not by itself establish that the external service is configured or that the route has passed an end-to-end test.

## Repository structure

The application archive includes the following main areas:

```text
.
├── src/
│   ├── components/
│   │   ├── AuthScreen.tsx
│   │   ├── DashboardView.tsx
│   │   ├── GmailIntegrationView.tsx
│   │   ├── ComplaintInboxView.tsx
│   │   ├── IncidentIntelligenceView.tsx
│   │   ├── ReviewRoutingView.tsx
│   │   ├── EvaluationLabView.tsx
│   │   └── SettingsView.tsx
│   ├── services/
│   ├── App.tsx
│   └── types.ts
├── server/
│   ├── ai/
│   │   ├── provider.ts
│   │   └── clustering.ts
│   ├── evaluation/
│   │   ├── dataset.ts
│   │   └── evaluator.ts
│   ├── gmail/
│   │   └── client.ts
│   ├── authMiddleware.ts
│   └── types.ts
├── server.ts
├── firestore.rules
├── firebase-applet-config.json
└── package.json
```

## Synthetic evaluation dataset — revised version

A revised, separately supplied dataset package has been reviewed against the application archive. It is the **candidate canonical evaluation dataset** for the next integration step.

### Dataset composition

| Category | Records |
|---|---:|
| Actionable grievances | 240 |
| Non-grievance email distractors | 24 |
| **Total** | **264** |

The 240 actionable grievances are evenly distributed across six departments: **40 records per department**.

### Urgency distribution

| Expected urgency | Records |
|---|---:|
| Critical | 46 |
| High | 90 |
| Medium | 62 |
| Low | 42 |
| Unknown (non-grievance distractors) | 24 |
| **Total** | **264** |

The urgency labels are not evenly distributed. Evaluation should therefore report per-class results, not only an overall score.

### Additional test coverage

The revised dataset package includes:
- explicit, ambiguous, and missing location cases;
- shared-incident reports;
- same-department singleton complaints that should remain separate;
- lexical or contextual false-match traps;
- cross-department boundary cases;
- non-grievance inbox distractors;
- ground-truth incident-cluster labels;
- curated positive and negative semantic-match pairs; and
- dataset integrity validation and Firestore seed adapters.

The package defines **24 shared incident clusters** and **64 curated semantic-match pairs**. The validator checks record IDs, synthetic sender domains, required fields, incident membership, semantic-pair consistency, and Firestore seed constraints.

All records are synthetic. Sender identities and reserved test/example email domains are not real citizen identities.

### Dataset-to-application integration status

The revised dataset package and the current application archive are **not yet a drop-in match**:

- The application currently contains its own legacy synthetic generator and evaluation runner in `server/evaluation/dataset.ts` and `server/evaluation/evaluator.ts`.
- That application generator describes a 232-record dataset (208 grievances and 24 non-grievance records).
- The revised dataset package defines a 264-record dataset (240 grievances and 24 non-grievance records), with a richer schema and separate ground-truth fixtures.
- The revised package includes adapters for Firestore complaint seeds and evaluation-run payloads, but the application evaluation runner still imports the legacy generator.

**Therefore, the revised 264-record dataset is documented here as the candidate canonical dataset, not as already integrated into the live application evaluation pipeline.** The next integration task is to adapt the application evaluator and UI to consume the revised dataset and its ground truth, remove or clearly retire the legacy generator, and run the validator and measured evaluation. Do not report results from the revised dataset until that integration and execution have been completed.

## AI and evaluation approach

The current application source is structured around Gemini API inference. The revised dataset is for evaluation and test coverage; it does not, by itself, fine-tune or train a foundation model.

Recommended sequence:
1. Integrate and validate the revised dataset.
2. Run reproducible baseline evaluations for grievance relevance, department classification, urgency, semantic matching, and incident grouping.
3. Inspect per-class errors, false merges, and missed related pairs.
4. Improve prompts, preprocessing, similarity thresholds, and contextual matching.
5. Consider fine-tuning only if a supported training workflow is available and the measured results justify it.

Do not claim that model training has occurred unless an actual training or fine-tuning job has been run and its output evaluated on held-out data.

## Setup

### Prerequisites

- Node.js compatible with the versions in `package.json`
- npm
- Firebase project configuration
- Gemini API key
- Google OAuth configuration and Gmail API permissions for real Gmail use

### Install dependencies

```bash
npm install
```

### Configure environment

Create a local environment file based on `.env.example` and provide the required values through your development environment or the platform's secret manager.

```env
GEMINI_API_KEY=your_gemini_api_key
APP_URL=your_application_url
```

Do not commit real API keys, OAuth secrets, access tokens, refresh tokens, or private service-account credentials.

Firebase client configuration is supplied separately through the Firebase setup for the application. Confirm that Firestore rules are deployed and that authenticated user data is properly isolated before using real complaint data.

### Run locally

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Type-check

```bash
npm run lint
```

The commands above are defined by the application package. Successful execution and deployment should be verified in the target environment.

## Gmail authorization and synchronization

The application source separates Firebase employee authentication from Gmail authorization. Gmail API calls use a Gmail access token supplied for the connected mailbox.

The current server health description explicitly reports that unattended background refresh synchronization is **not implemented**. The interactive access-token approach supports user-initiated synchronization while the authorized session is active; it must not be described as reliable closed-browser background polling.

A production unattended-sync workflow requires a separately implemented and tested server-side OAuth authorization-code flow, secure refresh-token storage, appropriate Google OAuth verification, and a background synchronization mechanism.

Gmail read/send scopes and public-app verification requirements must be checked in the Google Cloud project before deployment. Forwarding must remain behind explicit employee approval and configured department destinations.

## Privacy and safety

- Use synthetic records for demonstrations and evaluation.
- Keep Gmail credentials and AI provider secrets server-side wherever applicable.
- Enforce authorization and user-level data isolation on backend operations.
- Do not expose one employee's private mailbox to another employee by default.
- Treat AI classifications, urgency, summaries, and incident groups as recommendations.
- Require human review before confirming incident groups or forwarding complaints.
- Do not invent missing locations, dates, recipients, or facts.
- Record forwarding outcomes only after verifying the Gmail API response.
- Review the deployed Firestore security rules and backend authorization before processing real citizen data.

## Current limitations and verification checklist

Before describing the project as production-ready, verify each item:

- [ ] Firebase Authentication configured and tested.
- [ ] Firestore rules deployed and tested for cross-user isolation.
- [ ] Gmail OAuth tested with the intended accounts and scopes.
- [ ] Gmail sync tested against real authorized inbox messages.
- [ ] Server-side unattended OAuth refresh and background sync implemented, if required.
- [ ] Gemini model identifiers and embedding model availability verified for the configured API.
- [ ] Revised 264-record dataset integrated into the application evaluator.
- [ ] Dataset integrity validator executed successfully.
- [ ] Evaluation run completed and results recorded from actual model predictions.
- [ ] False-match and missed-incident cases reviewed.
- [ ] Approved forwarding tested with configured destination addresses.
- [ ] Production deployment tested independently of the developer's PC.

## Team

**Team:** One Step Ahead

- Sri Krishna S
- Lohesh Kumar K N — Team Lead

**Project:** CivicPulse AI  
**Problem statement:** 1.3 — Petition Triage Engine for Citizen Grievances  
**Event:** HackNorth Polar Edition

---

*This README is intentionally conservative: it documents the revised dataset and the code structure while identifying integration and verification work that remains. Update the status checkboxes only after the corresponding tests have actually passed.*
