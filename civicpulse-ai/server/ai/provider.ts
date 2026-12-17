import { GoogleGenAI } from '@google/genai';
import {
  AnalyzedComplaintOutput,
  CIVIC_DEPARTMENTS,
  CivicDepartment,
  SupportedAIModel,
  SupportedEmbeddingModel,
  UrgencyLevel,
} from '../types.ts';

export interface ComplaintInput {
  id: string;
  subject: string;
  sender: string;
  bodyText: string;
  receivedAt: string;
}

export interface ClusterSynthesisInput {
  complaints: Array<{
    id: string;
    subject: string;
    summary: string;
    department: string;
    urgency: string;
    location: string;
    receivedAt: string;
  }>;
  avgSimilarity: number;
}

export interface ClusterSynthesisOutput {
  title: string;
  combinedSummary: string;
  groupingEvidence: string;
}

export interface CivicAIProvider {
  readonly providerName: string;
  analyzeComplaint(input: ComplaintInput, model: SupportedAIModel): Promise<AnalyzedComplaintOutput>;
  embedText(text: string, embeddingModel: SupportedEmbeddingModel): Promise<{ vector: number[]; modelUsed: string }>;
  synthesizeCluster(
    input: ClusterSynthesisInput,
    model: SupportedAIModel
  ): Promise<ClusterSynthesisOutput>;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    isGrievance: {
      type: 'boolean',
      description: 'True only if this email reports a citizen civic grievance, municipal service issue, infrastructure fault, public health hazard, or public safety concern. False for newsletters, promotional emails, OTPs, receipts, automated alerts, or personal unrelated correspondence.',
    },
    relevanceReason: {
      type: 'string',
      description: 'Concise 1-sentence reason explaining why this email is or is not a citizen civic grievance.',
    },
    summary: {
      type: 'string',
      description: 'Concise 1-2 sentence factual summary strictly grounded in the source email.',
    },
    department: {
      type: 'string',
      enum: [...CIVIC_DEPARTMENTS, 'Not a Grievance'],
      description: 'The single best-matching municipal department, or Not a Grievance if isGrievance is false.',
    },
    urgency: {
      type: 'string',
      enum: ['Low', 'Medium', 'High', 'Critical', 'Unknown'],
      description: 'Urgency level based on public safety risk, essential utility outage, or vulnerable populations mentioned in the email.',
    },
    urgencyReason: {
      type: 'string',
      description: 'Clear explanation citing specific facts from the email justifying the urgency level.',
    },
    classificationReason: {
      type: 'string',
      description: 'Clear explanation citing evidence from the email justifying the department classification.',
    },
    location: {
      type: 'string',
      description: 'Exact street, ward, neighborhood, or landmark stated in the email. Return "Unknown" if no location appears in the email. Never invent a location.',
    },
    supportingDetails: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 5 short factual bullet points quoted or directly derived from the email.',
    },
    confidence: {
      type: 'number',
      description: 'Model confidence score between 0.0 and 1.0.',
    },
  },
  required: [
    'isGrievance',
    'relevanceReason',
    'summary',
    'department',
    'urgency',
    'urgencyReason',
    'classificationReason',
    'location',
    'supportingDetails',
    'confidence',
  ],
};

const CLUSTER_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short factual incident title (5-12 words) grounded only in the provided complaints.',
    },
    combinedSummary: {
      type: 'string',
      description: '2-3 sentence synthesis summarizing what citizens are reporting across these messages without inventing missing facts.',
    },
    groupingEvidence: {
      type: 'string',
      description: 'Explicit explanation of why these reports appear semantically related (shared issue type, overlapping locations/landmarks, or timeframe), noting that officer verification is required.',
    },
  },
  required: ['title', 'combinedSummary', 'groupingEvidence'],
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class GeminiAIProvider implements CivicAIProvider {
  readonly providerName = 'Google Gemini API';
  private client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 20000,
      },
    });
  }

  private async runInteractionWithRetry(params: {
    model: SupportedAIModel;
    systemInstruction: string;
    input: string;
    schema: Record<string, unknown>;
  }): Promise<{ text: string; modelUsed: string }> {
    const modelsToTry: SupportedAIModel[] =
      params.model === 'gemini-4-hydrogen'
        ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']
        : ['gemini-3.5-flash-lite'];

    let lastError: unknown;
    for (const candidateModel of modelsToTry) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const interaction = await this.client.interactions.create({
            model: candidateModel,
            system_instruction: params.systemInstruction,
            input: params.input,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.schema,
            },
          });
          const text = interaction.output_text?.trim();
          if (!text) {
            throw new Error(`Empty response from ${candidateModel}`);
          }
          return { text, modelUsed: candidateModel };
        } catch (err: unknown) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('Timeout') ||
            msg.includes('high demand');
          if (!isTransient) {
            throw err;
          }
          await sleep(600 * (attempt + 1));
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async analyzeComplaint(
    input: ComplaintInput,
    model: SupportedAIModel
  ): Promise<AnalyzedComplaintOutput> {
    const systemInstruction =
      'You are an accurate municipal grievance triage analyst for CivicPulse AI. ' +
      'Analyze the provided email strictly using facts present in the text. ' +
      'NEVER invent locations, dates, names, or facts not written in the email. ' +
      'If location is absent, set location to "Unknown". ' +
      'Exclude newsletters, spam, marketing, receipts, or non-civic messages by setting isGrievance=false and department="Not a Grievance".';

    const prompt = [
      `Email Subject: ${input.subject}`,
      `From: ${input.sender}`,
      `Received At: ${input.receivedAt}`,
      'Email Body:',
      input.bodyText.slice(0, 8000),
    ].join('\n');

    const { text, modelUsed } = await this.runInteractionWithRetry({
      model,
      systemInstruction,
      input: prompt,
      schema: ANALYSIS_SCHEMA,
    });

    const parsed = JSON.parse(text) as {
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
    };

    const validDept = [...CIVIC_DEPARTMENTS, 'Not a Grievance'].includes(parsed.department)
      ? parsed.department
      : 'Not a Grievance';
    const validUrgency = ['Low', 'Medium', 'High', 'Critical', 'Unknown'].includes(parsed.urgency)
      ? parsed.urgency
      : 'Unknown';

    return {
      isGrievance: Boolean(parsed.isGrievance),
      relevanceReason: (parsed.relevanceReason || 'No reason provided').slice(0, 580),
      summary: (parsed.summary || input.subject).slice(0, 1180),
      department: parsed.isGrievance ? validDept : 'Not a Grievance',
      urgency: parsed.isGrievance ? validUrgency : 'Unknown',
      urgencyReason: (parsed.urgencyReason || 'No urgency justification returned.').slice(0, 780),
      classificationReason: (parsed.classificationReason || 'No classification justification returned.').slice(0, 780),
      location: (parsed.location || 'Unknown').trim().slice(0, 230) || 'Unknown',
      supportingDetails: Array.isArray(parsed.supportingDetails)
        ? parsed.supportingDetails.slice(0, 6).map((s) => String(s).slice(0, 200))
        : [],
      confidence:
        typeof parsed.confidence === 'number'
          ? Math.max(0, Math.min(1, Number(parsed.confidence.toFixed(2))))
          : 0.5,
      aiProvider: this.providerName,
      aiModelUsed: modelUsed,
    };
  }

  async embedText(
    text: string,
    embeddingModel: SupportedEmbeddingModel
  ): Promise<{ vector: number[]; modelUsed: string }> {
    const clean = text.trim().slice(0, 6000);
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await this.client.models.embedContent({
          model: embeddingModel,
          contents: [clean],
        });
        const values = result.embeddings?.[0]?.values;
        if (!values || !values.length) {
          throw new Error(`No embedding values returned from ${embeddingModel}`);
        }
        // Round floats to 5 decimals so Firestore arrays stay compact while preserving cosine accuracy
        const compact = values.map((v) => Math.round(v * 100000) / 100000);
        return { vector: compact, modelUsed: embeddingModel };
      } catch (err: unknown) {
        lastError = err;
        await sleep(500 * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async synthesizeCluster(
    input: ClusterSynthesisInput,
    model: SupportedAIModel
  ): Promise<ClusterSynthesisOutput> {
    const systemInstruction =
      'You synthesize a proposed civic incident from multiple citizen grievance reports. ' +
      'State only facts present in the reports. Never fabricate locations, numbers, or causes. ' +
      'Explain clearly why the reports appear related and note that human officer confirmation is required.';

    const lines = input.complaints.map(
      (c, idx) =>
        `Report ${idx + 1}: [${c.department} | ${c.urgency} | Location: ${c.location} | Date: ${c.receivedAt}] Subject: "${c.subject}". Summary: ${c.summary}`
    );
    lines.push(`Measured mean embedding cosine similarity: ${(input.avgSimilarity * 100).toFixed(1)}%`);

    const { text } = await this.runInteractionWithRetry({
      model,
      systemInstruction,
      input: lines.join('\n'),
      schema: CLUSTER_SCHEMA,
    });

    const parsed = JSON.parse(text) as ClusterSynthesisOutput;
    return {
      title: (parsed.title || 'Proposed Civic Incident').slice(0, 230),
      combinedSummary: (parsed.combinedSummary || '').slice(0, 1950),
      groupingEvidence: (parsed.groupingEvidence || '').slice(0, 1450),
    };
  }
}

export function createConfiguredAIProvider(): CivicAIProvider {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Set it in Settings > Secrets.'
    );
  }
  return new GeminiAIProvider(apiKey);
}
