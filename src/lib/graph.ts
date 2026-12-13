import { LANES } from '../data/lanes';
import type {
  BubbleSnapshot,
  DependencyEdge,
  EdgeStrength,
  LaneId,
  LinkType,
  PrerequisiteEntry,
  PrerequisiteReport,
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

  // DFS 3-color cycle detection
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
  allowedStrengths?: Set<EdgeStrength>;
  allowedLinkTypes?: Set<LinkType>;
  maxDepth?: number;
}

function emptyLaneCounts(): Record<LaneId, number> {
  return Object.fromEntries(LANES.map((l) => [l.id, 0])) as Record<LaneId, number>;
}

/**
 * Recursively computes all prerequisite titles leading into `targetId`.
 * Only direct edges are authored in `edges`; indirect ancestors emerge by traversal.
 */
export function getPrerequisites(
  targetId: string,
  titles: TitleNode[],
  edges: DependencyEdge[],
  options: TraversalOptions = {},
): PrerequisiteReport | null {
  const titleMap = new Map(titles.map((t) => [t.id, t]));
  const target = titleMap.get(targetId);
  if (!target) return null;

  const incomingByTo = new Map<string, DependencyEdge[]>();
  for (const e of edges) {
    if (options.allowedStrengths && !options.allowedStrengths.has(e.strength)) continue;
    if (options.allowedLinkTypes && !options.allowedLinkTypes.has(e.linkType)) continue;
    const arr = incomingByTo.get(e.to) ?? [];
    arr.push(e);
    incomingByTo.set(e.to, arr);
  }

  const minDepth = new Map<string, number>();
  const viaEdgesMap = new Map<string, DependencyEdge[]>();
  const subgraphEdgeIds = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: targetId, depth: 0 }];
  minDepth.set(targetId, 0);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (options.maxDepth !== undefined && current.depth >= options.maxDepth) {
      continue;
    }

    const incoming = incomingByTo.get(current.id) ?? [];
    for (const edge of incoming) {
      if (!titleMap.has(edge.from)) continue;
      subgraphEdgeIds.add(edge.id);

      const nextDepth = current.depth + 1;
      const prevDepth = minDepth.get(edge.from);

      const via = viaEdgesMap.get(edge.from) ?? [];
      via.push(edge);
      viaEdgesMap.set(edge.from, via);

      if (prevDepth === undefined || nextDepth < prevDepth) {
        minDepth.set(edge.from, nextDepth);
        queue.push({ id: edge.from, depth: nextDepth });
      }
    }
  }

  const allAncestors: PrerequisiteEntry[] = [];
  const subgraphNodeIds = new Set<string>([targetId]);
  const laneBreakdown = emptyLaneCounts();
  let knownRuntimeMinutes = 0;
  let unknownRuntimeCount = 0;

  for (const [nodeId, depth] of minDepth.entries()) {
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
    let strongestStrength: EdgeStrength = viaEdges[0]?.strength ?? 'recommended';

    for (const edge of viaEdges) {
      if (LINK_PRIORITY[edge.linkType] > LINK_PRIORITY[strongestLinkType]) {
        strongestLinkType = edge.linkType;
      }
      if (STRENGTH_PRIORITY[edge.strength] > STRENGTH_PRIORITY[strongestStrength]) {
        strongestStrength = edge.strength;
      }
    }

    allAncestors.push({
      node,
      depth,
      viaEdges,
      strongestLinkType,
      strongestStrength,
    });
  }

  allAncestors.sort((a, b) => a.node.releaseDate.localeCompare(b.node.releaseDate));

  const direct = allAncestors.filter((entry) => entry.depth === 1);
  const indirect = allAncestors.filter((entry) => entry.depth >= 2);

  return {
    target,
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

  // 1) Backward walk from native MCU titles released <= asOfYear (what MCU pulled IN)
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

  // 2) Weakly connected component across active edges (captures outbound spin-offs too)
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
