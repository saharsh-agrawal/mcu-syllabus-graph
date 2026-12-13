export type LaneId =
  | 'pre-mcu-legacy'
  | 'fox-xmen'
  | 'mcu'
  | 'marvel-tv'
  | 'sony';

export type TitleType = 'film' | 'series' | 'special';

export type LinkType =
  | 'sequel'
  | 'mcu_thread'
  | 'multiverse_bridge'
  | 'canon_bridge'
  | 'post_credits'
  | 'cameo_nod';

export type EdgeStrength = 'essential' | 'recommended' | 'cameo';

export interface LaneDefinition {
  id: LaneId;
  label: string;
  shortLabel: string;
  studio: string;
  description: string;
  columnIndex: number;
  accentColor: string;
  badgeClass: string;
  borderClass: string;
}

export interface TitleNode {
  id: string;
  title: string;
  shortTitle?: string;
  type: TitleType;
  releaseDate: string; // YYYY-MM-DD
  releaseYear: number;
  /** Runtime in minutes; null when unreleased/unconfirmed as of Dec 2026 */
  runtimeMinutes: number | null;
  episodeCount?: number;
  lane: LaneId;
  originallyMcu: boolean;
  universeLabel: string;
  tagline: string;
}

export interface BridgeDetails {
  characters: string[];
  mechanism: string;
  summary: string;
}

export interface DependencyEdge {
  id: string;
  from: string;
  to: string;
  linkType: LinkType;
  strength: EdgeStrength;
  bridgeDetails: BridgeDetails;
}

export type SyllabusScope = 'core' | 'balanced' | 'full';

export interface PrerequisiteEntry {
  node: TitleNode;
  depth: number;
  /** Direct edges that caused this node to be included in the traversal */
  viaEdges: DependencyEdge[];
  strongestLinkType: LinkType;
  /** Bottleneck edge strength along the highest-relevance path to the target */
  effectiveStrength: EdgeStrength;
  /** Relevance score in (0, 1] decayed across hops from the target */
  relevanceScore: number;
}

export interface PrerequisiteReport {
  target: TitleNode;
  scope: SyllabusScope;
  direct: PrerequisiteEntry[];
  indirect: PrerequisiteEntry[];
  allAncestors: PrerequisiteEntry[];
  subgraphNodeIds: Set<string>;
  subgraphEdgeIds: Set<string>;
  totalTitles: number;
  knownRuntimeMinutes: number;
  unknownRuntimeCount: number;
  laneBreakdown: Record<LaneId, number>;
}

export interface BubbleSnapshot {
  asOfYear: number;
  /** Native MCU titles + external titles pulled IN as prerequisites/canon by MCU titles <= asOfYear */
  syllabusNodeIds: Set<string>;
  /** External titles that only borrow FROM the MCU (not yet pulled back into MCU canon/prerequisites) */
  outboundOnlyNodeIds: Set<string>;
  /** Union of syllabusNodeIds and outboundOnlyNodeIds */
  connectedNodeIds: Set<string>;
  connectedEdgeIds: Set<string>;
  externalPulledCount: number;
  totalMinutesInSyllabus: number;
  earliestExternalYear: number | null;
}
