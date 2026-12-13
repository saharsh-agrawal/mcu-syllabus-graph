import { LANES } from '../data/lanes';
import type {
  BubbleSnapshot,
  DependencyEdge,
  EdgeStrength,
  LaneId,
  LinkType,
  PrerequisiteEntry,
  PrerequisiteReport,
  SyllabusScope,
  TitleNode,
} from '../types/mcu';

const LINK_PRIORITY: Record<LinkType, number> = {
  multiverse_bridge: 6,
  canon_bridge: 5,
  post_credits: 4,
  mcu_thread: 3,
  sequel: 2,
  cameo_nod: 1,
};

const STRENGTH_PRIORITY: Record<EdgeStrength, number> = {
  essential: 3,
  recommended: 2,
  cameo: 1,
};

export const SCOPE_MIN_RELEVANCE: Record<SyllabusScope, number> = {
  core: 0.5,
  balanced: 0.3,
  full: 0,
};

function minStrength(a: EdgeStrength, b: EdgeStrength): EdgeStrength {
  return STRENGTH_PRIORITY[a] <= STRENGTH_PRIORITY[b] ? a : b;
}

function getEdgeRetentionFactor(edge: DependencyEdge): number {
  if (edge.linkType === 'sequel') {
    if (edge.strength === 'essential') return 0.85;
    if (edge.strength === 'recommended') return 0.6;
    return 0.25;
  }
  if (edge.strength === 'essential') return 0.72;
  if (edge.strength === 'recommended') return 0.48;
  return 0.2;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateGraph(
  titles: TitleNode[],
  edges: DependencyEdge[],
): GraphValidationResult {
  const errors: string[] = [];
  const titleMap = new Map<string, TitleNode>();

  for (const t of titles) {
    if (titleMap.has(t.id)) {
      errors.push(`Duplicate title id: ${t.id}`);
    }
    titleMap.set(t.id, t);
  }

  const edgeIdSet = new Set<string>();
  const pairSet = new Set<string>();
  const adj = new Map<string, string[]>();

  for (const e of edges) {
    if (edgeIdSet.has(e.id)) {
      errors.push(`Duplicate edge id: ${e.id}`);
    }
    edgeIdSet.add(e.id);

    const pairKey = `${e.from}->${e.to}`;
    if (pairSet.has(pairKey)) {
      errors.push(`Duplicate edge pair: ${pairKey}`);
    }
    pairSet.add(pairKey);

    const fromNode = titleMap.get(e.from);
    const toNode = titleMap.get(e.to);
    if (!fromNode) {
      errors.push(`Edge ${e.id} references unknown from node: ${e.from}`);
    }
    if (!toNode) {
      errors.push(`Edge ${e.id} references unknown to node: ${e.to}`);
    }
    if (fromNode && toNode) {
      if (fromNode.id === toNode.id) {
        errors.push(`Self-loop edge on ${fromNode.id}`);
      }
      if (fromNode.releaseDate > toNode.releaseDate) {
        errors.push(
          `Chronological inversion in edge ${e.id}: ${fromNode.id} (${fromNode.releaseDate}) -> ${toNode.id} (${toNode.releaseDate})`,
        );
      }
    }

    const list = adj.get(e.from) ?? [];
    list.push(e.to);
    adj.set(e.from, list);
  }

  const state = new Map<string, 0 | 1 | 2>();
  const hasCycle = (id: string): boolean => {
    const s = state.get(id) ?? 0;
    if (s === 1) return true;
    if (s === 2) return false;
    state.set(id, 1);
    for (const next of adj.get(id) ?? []) {
      if (hasCycle(next)) {
        errors.push(`Cycle detected involving edge ${id} -> ${next}`);
        return true;
      }
    }
    state.set(id, 2);
    return false;
  };

  for (const t of titles) {
    if ((state.get(t.id) ?? 0) === 0) {
      hasCycle(t.id);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface TraversalOptions {
  scope?: SyllabusScope;
}

function emptyLaneCounts(): Record<LaneId, number> {
  return Object.fromEntries(LANES.map((l) => [l.id, 0])) as Record<LaneId, number>;
}

/**
 * Recursively computes prerequisite titles for `targetId` using relevance-decay
 * propagation (`core` >= 0.50, `balanced` >= 0.30, `full` > 0) and bottleneck
 * path strength so distant/weak chains attenuate naturally.
 */
export function getPrerequisites(
  targetId: string,
  titles: TitleNode[],
  edges: DependencyEdge[],
  options: TraversalOptions = {},
): PrerequisiteReport | null {
  const scope: SyllabusScope = options.scope ?? 'full';
  const minScore = SCOPE_MIN_RELEVANCE[scope];
  const titleMap = new Map(titles.map((t) => [t.id, t]));
  const target = titleMap.get(targetId);
  if (!target) return null;

  const incomingByTo = new Map<string, DependencyEdge[]>();
  for (const e of edges) {
    const arr = incomingByTo.get(e.to) ?? [];
    arr.push(e);
    incomingByTo.set(e.to, arr);
  }

  // Dijkstra-style max-relevance propagation backward from target
  const bestScore = new Map<string, number>([[targetId, 1]]);
  const bestBottleneck = new Map<string, EdgeStrength>([[targetId, 'essential']]);
  const minDepth = new Map<string, number>([[targetId, 0]]);
  const viaEdgesMap = new Map<string, DependencyEdge[]>();

  // Priority queue (small graph, simple sorted pop is fast and deterministic)
  const queue: Array<{ id: string; score: number; depth: number }> = [
    { id: targetId, score: 1, depth: 0 },
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => b.score - a.score);
    const current = queue.shift()!;
    const currentBest = bestScore.get(current.id) ?? 0;
    if (current.score < currentBest - 1e-9) continue;

    const currentBottleneck = bestBottleneck.get(current.id) ?? 'essential';

    for (const edge of incomingByTo.get(current.id) ?? []) {
      if (!titleMap.has(edge.from)) continue;

      const candidateScore = current.score * getEdgeRetentionFactor(edge);
      if (minScore > 0 && candidateScore < minScore - 1e-9) continue;

      const candidateBottleneck = minStrength(currentBottleneck, edge.strength);
      const nextDepth = current.depth + 1;

      const via = viaEdgesMap.get(edge.from) ?? [];
      if (!via.some((v) => v.id === edge.id)) {
        via.push(edge);
        viaEdgesMap.set(edge.from, via);
      }

      const prevDepth = minDepth.get(edge.from);
      if (prevDepth === undefined || nextDepth < prevDepth) {
        minDepth.set(edge.from, nextDepth);
      }

      const prevScore = bestScore.get(edge.from) ?? 0;
      const prevBottleneck = bestBottleneck.get(edge.from);
      const improvesScore = candidateScore > prevScore + 1e-9;
      const tiesWithBetterStrength =
        Math.abs(candidateScore - prevScore) <= 1e-9 &&
        prevBottleneck !== undefined &&
        STRENGTH_PRIORITY[candidateBottleneck] > STRENGTH_PRIORITY[prevBottleneck];

      if (improvesScore || tiesWithBetterStrength) {
        bestScore.set(edge.from, candidateScore);
        bestBottleneck.set(edge.from, candidateBottleneck);
        queue.push({ id: edge.from, score: candidateScore, depth: nextDepth });
      }
    }
  }

  const allAncestors: PrerequisiteEntry[] = [];
  const subgraphNodeIds = new Set<string>([targetId]);
  const laneBreakdown = emptyLaneCounts();
  let knownRuntimeMinutes = 0;
  let unknownRuntimeCount = 0;

  for (const [nodeId, score] of bestScore.entries()) {
    if (nodeId === targetId) continue;
    const node = titleMap.get(nodeId);
    if (!node) continue;

    subgraphNodeIds.add(nodeId);
    laneBreakdown[node.lane] += 1;
    if (node.runtimeMinutes !== null) {
      knownRuntimeMinutes += node.runtimeMinutes;
    } else {
      unknownRuntimeCount += 1;
    }

    const viaEdges = viaEdgesMap.get(nodeId) ?? [];
    let strongestLinkType: LinkType = viaEdges[0]?.linkType ?? 'mcu_thread';
    for (const edge of viaEdges) {
      if (LINK_PRIORITY[edge.linkType] > LINK_PRIORITY[strongestLinkType]) {
        strongestLinkType = edge.linkType;
      }
    }

    allAncestors.push({
      node,
      depth: minDepth.get(nodeId) ?? 1,
      viaEdges,
      strongestLinkType,
      effectiveStrength: bestBottleneck.get(nodeId) ?? 'recommended',
      relevanceScore: Math.round(score * 100) / 100,
    });
  }

  allAncestors.sort((a, b) => a.node.releaseDate.localeCompare(b.node.releaseDate));

  // Include all edges whose endpoints are both inside the retained subgraph
  const subgraphEdgeIds = new Set<string>();
  for (const e of edges) {
    if (subgraphNodeIds.has(e.from) && subgraphNodeIds.has(e.to)) {
      if (scope === 'full') {
        subgraphEdgeIds.add(e.id);
      } else {
        const toScore = bestScore.get(e.to) ?? 0;
        if (toScore * getEdgeRetentionFactor(e) >= minScore - 1e-9) {
          subgraphEdgeIds.add(e.id);
        }
      }
    }
  }

  const direct = allAncestors.filter((entry) => entry.depth === 1);
  const indirect = allAncestors.filter((entry) => entry.depth >= 2);

  return {
    target,
    scope,
    direct,
    indirect,
    allAncestors,
    subgraphNodeIds,
    subgraphEdgeIds,
    totalTitles: allAncestors.length,
    knownRuntimeMinutes,
    unknownRuntimeCount,
    laneBreakdown,
  };
}

/**
 * Returns direct downstream titles that pull from `sourceId`.
 */
export function getDirectDependents(
  sourceId: string,
  titles: TitleNode[],
  edges: DependencyEdge[],
): Array<{ node: TitleNode; edge: DependencyEdge }> {
  const titleMap = new Map(titles.map((t) => [t.id, t]));
  return edges
    .filter((e) => e.from === sourceId)
    .map((edge) => ({ node: titleMap.get(edge.to), edge }))
    .filter((item): item is { node: TitleNode; edge: DependencyEdge } => Boolean(item.node))
    .sort((a, b) => a.node.releaseDate.localeCompare(b.node.releaseDate));
}

/**
 * Computes which titles belong to the MCU bubble as of `asOfYear`:
 * 1) `syllabusNodeIds`: native MCU titles + external titles pulled IN backward via
 *    edges whose target MCU/connected title released <= `asOfYear`.
 * 2) `outboundOnlyNodeIds`: external titles that only reference/borrow FROM the MCU
 *    without an MCU title pulling them back yet (e.g., Morbius, Spider-Verse, pre-2019 TV).
 */
export function getBubbleAsOf(
  asOfYear: number,
  titles: TitleNode[],
  edges: DependencyEdge[],
): BubbleSnapshot {
  const titleMap = new Map(titles.map((t) => [t.id, t]));
  const activeEdges = edges.filter((e) => {
    const fromNode = titleMap.get(e.from);
    const toNode = titleMap.get(e.to);
    return (
      fromNode !== undefined &&
      toNode !== undefined &&
      fromNode.releaseYear <= asOfYear &&
      toNode.releaseYear <= asOfYear
    );
  });

  const incomingByTo = new Map<string, DependencyEdge[]>();
  const adj = new Map<string, DependencyEdge[]>();
  for (const e of activeEdges) {
    const inList = incomingByTo.get(e.to) ?? [];
    inList.push(e);
    incomingByTo.set(e.to, inList);

    const fList = adj.get(e.from) ?? [];
    fList.push(e);
    adj.set(e.from, fList);

    const tList = adj.get(e.to) ?? [];
    tList.push(e);
    adj.set(e.to, tList);
  }

  const syllabusNodeIds = new Set<string>();
  const backQueue: string[] = [];
  for (const t of titles) {
    if (t.originallyMcu && t.releaseYear <= asOfYear) {
      syllabusNodeIds.add(t.id);
      backQueue.push(t.id);
    }
  }

  while (backQueue.length > 0) {
    const currentId = backQueue.shift()!;
    for (const edge of incomingByTo.get(currentId) ?? []) {
      if (!syllabusNodeIds.has(edge.from)) {
        syllabusNodeIds.add(edge.from);
        backQueue.push(edge.from);
      }
    }
  }

  const connectedNodeIds = new Set<string>(syllabusNodeIds);
  const connectedEdgeIds = new Set<string>();
  const fullQueue: string[] = [...syllabusNodeIds];

  while (fullQueue.length > 0) {
    const currentId = fullQueue.shift()!;
    for (const edge of adj.get(currentId) ?? []) {
      connectedEdgeIds.add(edge.id);
      const neighborId = edge.from === currentId ? edge.to : edge.from;
      if (!connectedNodeIds.has(neighborId)) {
        connectedNodeIds.add(neighborId);
        fullQueue.push(neighborId);
      }
    }
  }

  const outboundOnlyNodeIds = new Set<string>();
  for (const id of connectedNodeIds) {
    if (!syllabusNodeIds.has(id)) {
      outboundOnlyNodeIds.add(id);
    }
  }

  let externalPulledCount = 0;
  let totalMinutesInSyllabus = 0;
  let earliestExternalYear: number | null = null;

  for (const id of syllabusNodeIds) {
    const node = titleMap.get(id);
    if (!node) continue;
    if (node.runtimeMinutes !== null) {
      totalMinutesInSyllabus += node.runtimeMinutes;
    }
    if (!node.originallyMcu) {
      externalPulledCount += 1;
      if (earliestExternalYear === null || node.releaseYear < earliestExternalYear) {
        earliestExternalYear = node.releaseYear;
      }
    }
  }

  return {
    asOfYear,
    syllabusNodeIds,
    outboundOnlyNodeIds,
    connectedNodeIds,
    connectedEdgeIds,
    externalPulledCount,
    totalMinutesInSyllabus,
    earliestExternalYear,
  };
}

export function formatRuntime(minutes: number | null): string {
  if (minutes === null) return 'TBA';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}
