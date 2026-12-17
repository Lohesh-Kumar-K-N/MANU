import { cosineSimilarity, CivicAIProvider } from './provider.ts';
import { computeExplainablePriority, SupportedAIModel, UrgencyLevel } from '../types.ts';

export interface ClusterableComplaint {
  id: string;
  subject: string;
  summary: string;
  department: string;
  urgency: string;
  location: string;
  receivedAt: string;
  embeddingVector: number[];
  incidentId?: string;
}

export interface ProposedIncidentCluster {
  title: string;
  combinedSummary: string;
  department: string;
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
  pairScores: Array<{ a: string; b: string; cosine: number; adjusted: number; reason: string }>;
}

const URGENCY_RANK: Record<string, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

function extractWardOrSectorTokens(loc: string): string[] {
  const lower = (loc || '').toLowerCase();
  const matches = lower.match(/(?:ward|sector|zone|block|phase|mile)\s*[a-z0-9-]+/g);
  return matches ? matches.map((m) => m.replace(/\s+/g, ' ').trim()) : [];
}

export function computeContextualSimilarity(
  a: ClusterableComplaint,
  b: ClusterableComplaint
): { cosine: number; adjusted: number; reason: string } {
  const cosine = cosineSimilarity(a.embeddingVector, b.embeddingVector);
  let adjusted = cosine;
  const notes: string[] = [`semantic ${(cosine * 100).toFixed(1)}%`];

  // Department alignment
  if (a.department === b.department && a.department !== 'Not a Grievance') {
    adjusted += 0.03;
    notes.push(`same dept (${a.department})`);
  } else if (a.department !== b.department) {
    adjusted -= 0.08;
    notes.push(`different depts (${a.department} vs ${b.department})`);
  }

  // Ward/sector mismatch guard (prevents merging distant wards with similar wording)
  const wardsA = extractWardOrSectorTokens(a.location);
  const wardsB = extractWardOrSectorTokens(b.location);
  if (wardsA.length > 0 && wardsB.length > 0) {
    const overlap = wardsA.some((w) => wardsB.includes(w));
    if (overlap) {
      adjusted += 0.04;
      notes.push(`matching zone (${wardsA.find((w) => wardsB.includes(w))})`);
    } else {
      adjusted -= 0.14;
      notes.push(`distinct zones (${wardsA[0]} vs ${wardsB[0]})`);
    }
  } else if (
    a.location !== 'Unknown' &&
    b.location !== 'Unknown' &&
    a.location.toLowerCase() === b.location.toLowerCase()
  ) {
    adjusted += 0.04;
    notes.push(`same location (${a.location})`);
  }

  // Temporal proximity
  const tA = Date.parse(a.receivedAt);
  const tB = Date.parse(b.receivedAt);
  if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
    const diffDays = Math.abs(tA - tB) / (1000 * 60 * 60 * 24);
    if (diffDays <= 5) {
      adjusted += 0.02;
      notes.push(`within ${Math.max(1, Math.round(diffDays))}d`);
    } else if (diffDays > 30) {
      adjusted -= 0.05;
      notes.push(`${Math.round(diffDays)}d apart`);
    }
  }

  adjusted = Math.max(0, Math.min(1, Number(adjusted.toFixed(4))));
  return {
    cosine: Number(cosine.toFixed(4)),
    adjusted,
    reason: notes.join(' · '),
  };
}

export async function buildProposedClusters(params: {
  complaints: ClusterableComplaint[];
  threshold: number;
  provider: CivicAIProvider;
  aiModel: SupportedAIModel;
}): Promise<ProposedIncidentCluster[]> {
  const eligible = params.complaints.filter(
    (c) =>
      c.department !== 'Not a Grievance' &&
      c.department !== 'Pending' &&
      Array.isArray(c.embeddingVector) &&
      c.embeddingVector.length > 0
  );

  if (eligible.length < 2) return [];

  // Build adjacency list for pairs >= threshold
  const adj = new Map<string, Set<string>>();
  const pairMap = new Map<string, { a: string; b: string; cosine: number; adjusted: number; reason: string }>();

  for (const c of eligible) {
    adj.set(c.id, new Set());
  }

  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      const a = eligible[i];
      const b = eligible[j];
      const sim = computeContextualSimilarity(a, b);
      if (sim.adjusted >= params.threshold) {
        adj.get(a.id)?.add(b.id);
        adj.get(b.id)?.add(a.id);
        pairMap.set(`${a.id}::${b.id}`, {
          a: a.id,
          b: b.id,
          cosine: sim.cosine,
          adjusted: sim.adjusted,
          reason: sim.reason,
        });
      }
    }
  }

  // Connected components of size >= 2
  const visited = new Set<string>();
  const components: ClusterableComplaint[][] = [];
  const byId = new Map(eligible.map((c) => [c.id, c]));

  for (const c of eligible) {
    if (visited.has(c.id)) continue;
    const queue = [c.id];
    const comp: ClusterableComplaint[] = [];
    visited.add(c.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const item = byId.get(curr);
      if (item) comp.push(item);
      for (const nxt of adj.get(curr) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    if (comp.length >= 2) {
      components.push(comp);
    }
  }

  const proposals: ProposedIncidentCluster[] = [];

  for (const comp of components) {
    const pairScores: ProposedIncidentCluster['pairScores'] = [];
    for (let i = 0; i < comp.length; i += 1) {
      for (let j = i + 1; j < comp.length; j += 1) {
        const key1 = `${comp[i].id}::${comp[j].id}`;
        const key2 = `${comp[j].id}::${comp[i].id}`;
        const p = pairMap.get(key1) || pairMap.get(key2);
        if (p) pairScores.push(p);
      }
    }

    const avgSimilarity = pairScores.length
      ? Number((pairScores.reduce((acc, p) => acc + p.adjusted, 0) / pairScores.length).toFixed(3))
      : params.threshold;

    // Dominant department
    const deptCounts = new Map<string, number>();
    for (const item of comp) {
      deptCounts.set(item.department, (deptCounts.get(item.department) || 0) + 1);
    }
    const department = [...deptCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unknown';

    // Best specific location
    const knownLocs = comp
      .map((c) => c.location)
      .filter((l) => l && l.toLowerCase() !== 'unknown' && l.toLowerCase() !== 'unavailable');
    const location = knownLocs[0] || 'Unknown';

    // Earliest & latest dates
    const sortedDates = comp
      .map((c) => c.receivedAt)
      .filter((d) => !Number.isNaN(Date.parse(d)))
      .sort((a, b) => Date.parse(a) - Date.parse(b));
    const earliestDate = sortedDates[0] || comp[0].receivedAt;
    const latestDate = sortedDates[sortedDates.length - 1] || comp[0].receivedAt;

    // Highest urgency in group
    let maxUrgency: UrgencyLevel = 'Low';
    for (const item of comp) {
      if ((URGENCY_RANK[item.urgency] || 0) > (URGENCY_RANK[maxUrgency] || 0)) {
        maxUrgency = item.urgency as UrgencyLevel;
      }
    }

    const priority = computeExplainablePriority({
      urgency: maxUrgency,
      reportCount: comp.length,
      earliestDate,
      latestDate,
      location,
    });

    const synthesis = await params.provider.synthesizeCluster(
      {
        complaints: comp.map((c) => ({
          id: c.id,
          subject: c.subject,
          summary: c.summary,
          department: c.department,
          urgency: c.urgency,
          location: c.location,
          receivedAt: c.receivedAt,
        })),
        avgSimilarity,
      },
      params.aiModel
    );

    const evidenceSuffix =
      pairScores.length > 0
        ? ` Pairwise signals: ${pairScores
            .slice(0, 4)
            .map((p) => p.reason)
            .join('; ')}.`
        : '';

    proposals.push({
      title: synthesis.title,
      combinedSummary: synthesis.combinedSummary,
      department,
      location,
      complaintIds: comp.map((c) => c.id),
      reportCount: comp.length,
      earliestDate,
      latestDate,
      urgency: maxUrgency,
      priorityLevel: priority.priorityLevel,
      priorityScore: priority.priorityScore,
      priorityBreakdown: priority.priorityBreakdown,
      groupingEvidence: `${synthesis.groupingEvidence}${evidenceSuffix}`.slice(0, 1480),
      avgSimilarity,
      pairScores,
    });
  }

  return proposals.sort((a, b) => b.priorityScore - a.priorityScore);
}
