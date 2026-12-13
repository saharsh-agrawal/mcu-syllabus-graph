import { LANES } from '../data/lanes';
import type { DependencyEdge, LaneDefinition, LaneId, TitleNode } from '../types/mcu';

export const NODE_WIDTH = 244;
export const NODE_HEIGHT = 96;
export const STANDARD_LANE_WIDTH = 276;
export const MCU_DUAL_LANE_WIDTH = 552;
export const LANE_GAP = 84;
export const LEFT_RULER_WIDTH = 96;
export const TOP_HEADER_HEIGHT = 108;
export const ROW_HEIGHT = 118;
export const EMPTY_YEAR_GAP = 16;

export interface YearBandLayout {
  year: number;
  y: number;
  height: number;
  hasTitles: boolean;
}

export interface TimelineLayoutResult {
  positions: Record<string, { x: number; y: number }>;
  activeLanes: LaneDefinition[];
  laneBounds: Partial<Record<LaneId, { left: number; width: number; isDualMcu: boolean }>>;
  yearBands: YearBandLayout[];
  totalWidth: number;
  totalHeight: number;
}

function getSubSlotKey(title: TitleNode, isDualMcu: boolean): string {
  if (title.lane !== 'mcu' || !isDualMcu) return title.lane;
  return title.type === 'film' ? 'mcu:film' : 'mcu:series';
}

function getTitleX(
  title: TitleNode,
  laneBounds: Partial<Record<LaneId, { left: number; width: number; isDualMcu: boolean }>>,
): number {
  const bound = laneBounds[title.lane]!;
  if (title.lane !== 'mcu' || !bound.isDualMcu) {
    return bound.left + (bound.width - NODE_WIDTH) / 2;
  }
  const halfWidth = bound.width / 2;
  if (title.type === 'film') {
    return bound.left + (halfWidth - NODE_WIDTH) / 2;
  }
  return bound.left + halfWidth + (halfWidth - NODE_WIDTH) / 2;
}

function buildLayoutInternal(
  titles: TitleNode[],
  edges: DependencyEdge[],
  includeEmptyYears: boolean,
): TimelineLayoutResult {
  const sorted = [...titles].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));

  const presentLaneIds = new Set(sorted.map((t) => t.lane));
  const activeLanes = [...LANES]
    .filter((l) => includeEmptyYears || presentLaneIds.has(l.id))
    .sort((a, b) => a.columnIndex - b.columnIndex);

  const mcuHasFilms = sorted.some((t) => t.lane === 'mcu' && t.type === 'film');
  const mcuHasSeries = sorted.some((t) => t.lane === 'mcu' && t.type !== 'film');
  const isDualMcu = mcuHasFilms && mcuHasSeries;

  const laneBounds: Partial<
    Record<LaneId, { left: number; width: number; isDualMcu: boolean }>
  > = {};
  let cursorX = LEFT_RULER_WIDTH;
  for (const lane of activeLanes) {
    const dual = lane.id === 'mcu' && isDualMcu;
    const width = dual ? MCU_DUAL_LANE_WIDTH : STANDARD_LANE_WIDTH;
    laneBounds[lane.id] = { left: cursorX, width, isDualMcu: dual };
    cursorX += width + LANE_GAP;
  }

  const totalWidth = Math.max(640, cursorX - LANE_GAP + 48);

  if (sorted.length === 0) {
    return {
      positions: {},
      activeLanes,
      laneBounds,
      yearBands: [],
      totalWidth,
      totalHeight: TOP_HEADER_HEIGHT + 120,
    };
  }

  const incomingSameYear = new Map<string, string[]>();
  const titleById = new Map(sorted.map((t) => [t.id, t]));
  for (const e of edges) {
    const from = titleById.get(e.from);
    const to = titleById.get(e.to);
    if (from && to && from.releaseYear === to.releaseYear) {
      const list = incomingSameYear.get(to.id) ?? [];
      list.push(from.id);
      incomingSameYear.set(to.id, list);
    }
  }

  const titlesByYear = new Map<number, TitleNode[]>();
  for (const t of sorted) {
    const arr = titlesByYear.get(t.releaseYear) ?? [];
    arr.push(t);
    titlesByYear.set(t.releaseYear, arr);
  }

  const minYear = sorted[0].releaseYear;
  const maxYear = sorted[sorted.length - 1].releaseYear;

  const positions: Record<string, { x: number; y: number }> = {};
  const yearBands: YearBandLayout[] = [];
  let cursorY = TOP_HEADER_HEIGHT + 16;

  for (let year = minYear; year <= maxYear; year += 1) {
    const yearTitles = titlesByYear.get(year) ?? [];
    if (yearTitles.length === 0) {
      if (includeEmptyYears) {
        yearBands.push({
          year,
          y: cursorY,
          height: EMPTY_YEAR_GAP,
          hasTitles: false,
        });
        cursorY += EMPTY_YEAR_GAP;
      }
      continue;
    }

    const rowIndexById = new Map<string, number>();
    const nextRowForSubSlot = new Map<string, number>();
    let maxRowInYear = 0;

    for (const title of yearTitles) {
      const bound = laneBounds[title.lane];
      const slotKey = getSubSlotKey(title, bound?.isDualMcu ?? false);
      const slotNext = nextRowForSubSlot.get(slotKey) ?? 0;

      let depMin = 0;
      for (const prereqId of incomingSameYear.get(title.id) ?? []) {
        const prereqRow = rowIndexById.get(prereqId);
        if (prereqRow !== undefined) {
          depMin = Math.max(depMin, prereqRow + 1);
        }
      }

      const assignedRow = Math.max(slotNext, depMin);
      rowIndexById.set(title.id, assignedRow);
      nextRowForSubSlot.set(slotKey, assignedRow + 1);
      maxRowInYear = Math.max(maxRowInYear, assignedRow);

      positions[title.id] = {
        x: getTitleX(title, laneBounds),
        y: cursorY + 10 + assignedRow * ROW_HEIGHT,
      };
    }

    const bandHeight = (maxRowInYear + 1) * ROW_HEIGHT + 10;
    yearBands.push({
      year,
      y: cursorY,
      height: bandHeight,
      hasTitles: true,
    });
    cursorY += bandHeight;
  }

  return {
    positions,
    activeLanes,
    laneBounds,
    yearBands,
    totalWidth,
    totalHeight: cursorY + 44,
  };
}

/** Full 1998–2026 timeline layout across all 5 studio lanes. */
export function computeTimelineLayout(
  titles: TitleNode[],
  edges: DependencyEdge[],
): TimelineLayoutResult {
  return buildLayoutInternal(titles, edges, true);
}

/**
 * Compact Focused Tree layout for a selected target title:
 * omits unrelated titles, unused studio lanes, and empty gap years
 * so the prerequisite tree fits cleanly and legibly on screen.
 */
export function computeFocusedLayout(
  titles: TitleNode[],
  edges: DependencyEdge[],
  subgraphNodeIds: Set<string>,
  subgraphEdgeIds: Set<string>,
): TimelineLayoutResult {
  const subTitles = titles.filter((t) => subgraphNodeIds.has(t.id));
  const subEdges = edges.filter((e) => subgraphEdgeIds.has(e.id));
  return buildLayoutInternal(subTitles, subEdges, false);
}

/**
 * Checks whether a straight vertical segment between `fromId` and `toId` would pass
 * through any intermediate card sitting in the same horizontal X column.
 */
export function hasIntermediateCardInColumn(
  fromId: string,
  toId: string,
  positions: Record<string, { x: number; y: number }>,
): boolean {
  const fromPos = positions[fromId];
  const toPos = positions[toId];
  if (!fromPos || !toPos) return false;
  if (Math.abs(fromPos.x - toPos.x) > 10) return false;

  const minY = Math.min(fromPos.y, toPos.y);
  const maxY = Math.max(fromPos.y, toPos.y);

  for (const [id, pos] of Object.entries(positions)) {
    if (id === fromId || id === toId) continue;
    if (Math.abs(pos.x - fromPos.x) <= 10 && pos.y > minY && pos.y < maxY) {
      return true;
    }
  }
  return false;
}
