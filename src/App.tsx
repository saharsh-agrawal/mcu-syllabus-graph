import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type Node,
  type NodeTypes,
} from '@xyflow/react';
import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BridgeEdge, type BridgeFlowEdge } from './components/BridgeEdge';
import {
  LaneBackdrop,
  YearBand,
  type LaneBackdropNode,
  type YearBandNode,
} from './components/CanvasBackdropNodes';
import { CanvasLegend } from './components/CanvasLegend';
import { SyllabusDrawer, type StrengthFilterMode } from './components/SyllabusDrawer';
import { TitleCardNode, type NodeVisualStatus, type TitleFlowNode } from './components/TitleCardNode';
import { TopBar, type ExplorerMode } from './components/TopBar';
import { EDGES } from './data/edges';
import { LANE_BY_ID } from './data/lanes';
import { TITLES, TITLE_BY_ID } from './data/titles';
import { getBubbleAsOf, getDirectDependents, getPrerequisites } from './lib/graph';
import {
  computeFocusedLayout,
  computeTimelineLayout,
  hasIntermediateCardInColumn,
  NODE_HEIGHT,
  NODE_WIDTH,
  TOP_HEADER_HEIGHT,
} from './lib/layout';
import type { EdgeStrength } from './types/mcu';

type CanvasNode = TitleFlowNode | LaneBackdropNode | YearBandNode;

const nodeTypes: NodeTypes = {
  titleCard: TitleCardNode,
  laneBackdrop: LaneBackdrop,
  yearBand: YearBand,
};

const edgeTypes: EdgeTypes = {
  bridgeEdge: BridgeEdge,
};

const WATCHED_STORAGE_KEY = 'mcu-syllabus-watched-v1';

const YEAR_MILESTONES: Record<number, string> = {
  1998: 'Earliest Pull',
  2008: 'MCU Launch',
  2019: 'First TV Bridge',
  2021: 'Multiverse Opens',
  2024: 'Fox Void Merge',
  2026: 'Doomsday',
};

function loadWatchedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(WATCHED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function getAllowedStrengths(filter: StrengthFilterMode): Set<EdgeStrength> | undefined {
  if (filter === 'all') return undefined;
  if (filter === 'essential_recommended') return new Set(['essential', 'recommended']);
  return new Set(['essential']);
}

function SyllabusCanvasApp() {
  const { fitView } = useReactFlow();

  const [mode, setMode] = useState<ExplorerMode>('focused');
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(
    'deadpool-wolverine-2024',
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [bubbleYear, setBubbleYear] = useState<number>(2026);
  const [showInternalMcuOnMap, setShowInternalMcuOnMap] = useState<boolean>(false);
  const [strengthFilter, setStrengthFilter] = useState<StrengthFilterMode>('all');
  const [watchedIds, setWatchedIds] = useState<Set<string>>(() => loadWatchedIds());

  useEffect(() => {
    try {
      localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify([...watchedIds]));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchedIds]);

  const allowedStrengths = useMemo(
    () => getAllowedStrengths(strengthFilter),
    [strengthFilter],
  );

  const report = useMemo(() => {
    if (!selectedTargetId) return null;
    return getPrerequisites(selectedTargetId, TITLES, EDGES, { allowedStrengths });
  }, [selectedTargetId, allowedStrengths]);

  const directDependents = useMemo(() => {
    if (!selectedTargetId) return [];
    return getDirectDependents(selectedTargetId, TITLES, EDGES);
  }, [selectedTargetId]);

  const bubbleSnapshot = useMemo(
    () => getBubbleAsOf(bubbleYear, TITLES, EDGES),
    [bubbleYear],
  );

  // In 'focused' mode with a selected target, compute compact layout for ONLY its subgraph!
  const isCompactFocused = mode === 'focused' && report !== null;

  const visibleTitles = useMemo(() => {
    if (isCompactFocused && report) {
      return TITLES.filter((t) => report.subgraphNodeIds.has(t.id));
    }
    return TITLES;
  }, [isCompactFocused, report]);

  const layout = useMemo(() => {
    if (isCompactFocused && report) {
      return computeFocusedLayout(
        TITLES,
        EDGES,
        report.subgraphNodeIds,
        report.subgraphEdgeIds,
      );
    }
    return computeTimelineLayout(TITLES, EDGES);
  }, [isCompactFocused, report]);

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null;
    const found = EDGES.find((e) => e.id === selectedEdgeId) ?? null;
    if (!found) return null;
    if (allowedStrengths && !allowedStrengths.has(found.strength)) return null;
    return found;
  }, [selectedEdgeId, allowedStrengths]);

  const hoveredEdge = useMemo(() => {
    if (!hoveredEdgeId) return null;
    return EDGES.find((e) => e.id === hoveredEdgeId) ?? null;
  }, [hoveredEdgeId]);

  const handleToggleWatched = useCallback((id: string) => {
    setWatchedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectTarget = useCallback((id: string | null) => {
    setSelectedTargetId(id);
    setSelectedEdgeId(null);
  }, []);

  const handleModeChange = useCallback((nextMode: ExplorerMode) => {
    setMode(nextMode);
    setSelectedEdgeId(null);
    if (nextMode === 'timeline') {
      setSelectedTargetId(null);
    } else if (!selectedTargetId) {
      setSelectedTargetId('deadpool-wolverine-2024');
    }
  }, [selectedTargetId]);

  const depthByNodeId = useMemo(() => {
    const map = new Map<string, number>();
    const directHintMap = new Map<string, string>();
    if (!report) return { depthMap: map, directHintMap };
    for (const entry of report.allAncestors) {
      map.set(entry.node.id, entry.depth);
      if (entry.depth === 1 && entry.viaEdges[0]) {
        const chars = entry.viaEdges[0].bridgeDetails.characters[0]?.split('(')[0]?.trim();
        directHintMap.set(
          entry.node.id,
          chars && chars.length > 0 ? chars : entry.viaEdges[0].bridgeDetails.mechanism,
        );
      }
    }
    return { depthMap: map, directHintMap };
  }, [report]);

  const nodes: CanvasNode[] = useMemo(() => {
    const laneBackdrops: LaneBackdropNode[] = layout.activeLanes.map((lane) => {
      const bounds = layout.laneBounds[lane.id]!;
      return {
        id: `lane-${lane.id}`,
        type: 'laneBackdrop',
        position: { x: bounds.left, y: 12 },
        width: bounds.width,
        height: layout.totalHeight - 24,
        data: {
          lane,
          width: bounds.width,
          height: layout.totalHeight - 24,
          isDualMcu: bounds.isDualMcu,
        },
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -20,
      };
    });

    const yearBands: YearBandNode[] = layout.yearBands.map((band, idx) => ({
      id: `year-${band.year}`,
      type: 'yearBand',
      position: { x: 8, y: band.y },
      width: layout.totalWidth - 16,
      height: band.height,
      data: {
        year: band.year,
        width: layout.totalWidth - 16,
        height: band.height,
        hasTitles: band.hasTitles,
        isEven: idx % 2 === 0,
        milestoneLabel: YEAR_MILESTONES[band.year],
      },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: -10,
    }));

    const titleNodes: TitleFlowNode[] = visibleTitles.map((t) => {
      let status: NodeVisualStatus = 'normal';

      if (mode === 'timeline' && !selectedTargetId) {
        if (t.releaseYear > bubbleYear) {
          status = 'bubble-outside';
        } else if (bubbleSnapshot.syllabusNodeIds.has(t.id)) {
          status = 'bubble-syllabus';
        } else if (bubbleSnapshot.outboundOnlyNodeIds.has(t.id)) {
          status = 'bubble-outbound';
        } else {
          status = 'bubble-outside';
        }
      } else if (report) {
        if (t.id === report.target.id) {
          status = 'target';
        } else {
          const d = depthByNodeId.depthMap.get(t.id);
          if (d === 1) status = 'direct';
          else if (d !== undefined && d >= 2) status = 'indirect';
          else status = 'dimmed';
        }
      } else if (selectedEdge) {
        if (t.id === selectedEdge.from || t.id === selectedEdge.to) {
          status = 'direct';
        } else {
          status = 'dimmed';
        }
      }

      return {
        id: t.id,
        type: 'titleCard',
        position: layout.positions[t.id] ?? { x: 0, y: TOP_HEADER_HEIGHT },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        data: {
          titleData: t,
          status,
          depth: depthByNodeId.depthMap.get(t.id),
          directHint: depthByNodeId.directHintMap.get(t.id),
          isWatched: watchedIds.has(t.id),
          isSelected: t.id === selectedTargetId,
          onSelect: handleSelectTarget,
          onToggleWatched: handleToggleWatched,
        },
        draggable: false,
        zIndex: 10,
      };
    });

    return [...laneBackdrops, ...yearBands, ...titleNodes];
  }, [
    layout,
    visibleTitles,
    mode,
    selectedTargetId,
    bubbleYear,
    bubbleSnapshot,
    report,
    depthByNodeId,
    selectedEdge,
    watchedIds,
    handleSelectTarget,
    handleToggleWatched,
  ]);

  const edges: BridgeFlowEdge[] = useMemo(() => {
    const visibleEdges = EDGES.filter((e) => {
      if (allowedStrengths && !allowedStrengths.has(e.strength)) return false;
      if (isCompactFocused && report) {
        return report.subgraphEdgeIds.has(e.id);
      }
      // On the Full Bridge Map (without a selected title), hide internal MCU-to-MCU spaghetti unless toggled on
      if (mode === 'timeline' && !selectedTargetId && !showInternalMcuOnMap) {
        const fromNode = TITLE_BY_ID[e.from];
        const toNode = TITLE_BY_ID[e.to];
        if (fromNode?.lane === 'mcu' && toNode?.lane === 'mcu') {
          return false;
        }
      }
      return true;
    });

    const crossCorridorCount = new Map<string, number>();
    const gutterSkipCount = new Map<string, number>();

    return visibleEdges.map((e) => {
      const fromNode = TITLE_BY_ID[e.from];
      const toNode = TITLE_BY_ID[e.to];
      const fromCol = fromNode ? LANE_BY_ID[fromNode.lane].columnIndex : 0;
      const toCol = toNode ? LANE_BY_ID[toNode.lane].columnIndex : 0;
      const isCrossLane =
        fromNode !== undefined && toNode !== undefined && fromNode.lane !== toNode.lane;

      let sourceHandle = 'bottom';
      let targetHandle = 'top';
      let stepOffset = 22;

      if (isCrossLane) {
        if (fromCol < toCol) {
          sourceHandle = 'right-src';
          targetHandle = 'left-tgt';
        } else {
          sourceHandle = 'left-src';
          targetHandle = 'right-tgt';
        }
        const corridorKey = `${Math.min(fromCol, toCol)}-${Math.max(fromCol, toCol)}`;
        const idx = crossCorridorCount.get(corridorKey) ?? 0;
        crossCorridorCount.set(corridorKey, idx + 1);
        stepOffset = 22 + (idx % 4) * 10;
      } else if (hasIntermediateCardInColumn(e.from, e.to, layout.positions)) {
        // Route skip-row edges cleanly along the side gutter instead of crossing cards!
        const routeLeft =
          fromNode?.lane === 'pre-mcu-legacy' ||
          fromNode?.lane === 'fox-xmen' ||
          (fromNode?.lane === 'mcu' && fromNode.type === 'film');

        sourceHandle = routeLeft ? 'left-src' : 'right-src';
        targetHandle = routeLeft ? 'left-tgt' : 'right-tgt';

        const gutterKey = `${fromNode?.lane ?? 'x'}-${routeLeft ? 'L' : 'R'}`;
        const idx = gutterSkipCount.get(gutterKey) ?? 0;
        gutterSkipCount.set(gutterKey, idx + 1);
        stepOffset = 18 + (idx % 4) * 10;
      }

      let isHighlighted = false;
      let isDimmed = false;

      if (mode === 'timeline' && !selectedTargetId) {
        const active = bubbleSnapshot.connectedEdgeIds.has(e.id);
        isHighlighted = active && isCrossLane;
        isDimmed = !active;
      } else if (report) {
        const inSubgraph = report.subgraphEdgeIds.has(e.id);
        isHighlighted = inSubgraph;
        isDimmed = !inSubgraph;
      } else if (selectedEdge) {
        isHighlighted = e.id === selectedEdge.id;
        isDimmed = e.id !== selectedEdge.id;
      }

      const isSelected = e.id === selectedEdgeId;
      const isHovered = e.id === hoveredEdgeId;

      return {
        id: e.id,
        source: e.from,
        target: e.to,
        sourceHandle,
        targetHandle,
        type: 'bridgeEdge',
        animated: (isHighlighted || isHovered) && e.linkType === 'multiverse_bridge',
        data: {
          dependency: e,
          isCrossLane,
          isHighlighted,
          isDimmed,
          isSelected,
          isHovered,
          stepOffset,
        },
        zIndex: isSelected || isHovered ? 30 : isHighlighted ? 20 : 1,
      };
    });
  }, [
    allowedStrengths,
    isCompactFocused,
    report,
    mode,
    selectedTargetId,
    showInternalMcuOnMap,
    layout.positions,
    bubbleSnapshot,
    selectedEdge,
    selectedEdgeId,
    hoveredEdgeId,
  ]);

  const handleFitView = useCallback(() => {
    const titleOnlyNodes = visibleTitles.map((t) => ({ id: t.id })) as Node[];
    fitView({ nodes: titleOnlyNodes, padding: 0.12, duration: 450 });
  }, [visibleTitles, fitView]);

  // Refit cleanly whenever target or mode layout changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const titleOnlyNodes = visibleTitles.map((t) => ({ id: t.id })) as Node[];
      if (titleOnlyNodes.length > 0) {
        fitView({ nodes: titleOnlyNodes, padding: 0.12, duration: 400 });
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTargetId, mode, isCompactFocused, strengthFilter]);

  const hoveredFrom = hoveredEdge ? TITLE_BY_ID[hoveredEdge.from] : null;
  const hoveredTo = hoveredEdge ? TITLE_BY_ID[hoveredEdge.to] : null;

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-950 text-slate-100">
      <TopBar
        titles={TITLES}
        mode={mode}
        onModeChange={handleModeChange}
        selectedTargetId={selectedTargetId}
        onSelectTarget={handleSelectTarget}
        bubbleYear={bubbleYear}
        onBubbleYearChange={setBubbleYear}
        bubbleSnapshot={bubbleSnapshot}
        showInternalMcuOnMap={showInternalMcuOnMap}
        onToggleInternalMcuOnMap={setShowInternalMcuOnMap}
        onFitView={handleFitView}
        watchedCount={watchedIds.size}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="relative min-h-[420px] flex-1 bg-slate-950">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={0.1}
            maxZoom={1.75}
            nodesDraggable={false}
            nodesConnectable={false}
            onEdgeClick={(_, edge) => setSelectedEdgeId(edge.id)}
            onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
            onEdgeMouseLeave={() => setHoveredEdgeId(null)}
            onPaneClick={() => setSelectedEdgeId(null)}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={28}
              size={1}
              color="#1e293b"
            />
            <Controls position="bottom-right" showInteractive={false} />
            <MiniMap
              position="top-right"
              pannable
              zoomable
              nodeStrokeWidth={0}
              nodeColor={(n) => {
                if (n.type !== 'titleCard') return 'rgba(0,0,0,0)';
                const data = n.data as TitleFlowNode['data'];
                if (data.status === 'dimmed' || data.status === 'bubble-outside') {
                  return '#334155';
                }
                return LANE_BY_ID[data.titleData.lane].accentColor;
              }}
              maskColor="rgba(2, 6, 23, 0.45)"
            />
            <Panel position="bottom-left">
              <CanvasLegend />
            </Panel>

            {/* Stable bottom-center edge hover tooltip — never jumps under cursor */}
            {hoveredEdge && hoveredFrom && hoveredTo && (
              <Panel position="bottom-center">
                <div className="pointer-events-none max-w-md rounded-xl border border-amber-400/40 bg-slate-950/95 px-3.5 py-2 text-xs shadow-2xl backdrop-blur-md">
                  <div className="flex items-center gap-1.5 font-semibold text-white">
                    <span>
                      {hoveredFrom.shortTitle ?? hoveredFrom.title} ({hoveredFrom.releaseYear})
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      {hoveredTo.shortTitle ?? hoveredTo.title} ({hoveredTo.releaseYear})
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-200/90">
                    {hoveredEdge.bridgeDetails.characters.slice(0, 3).join(', ')} ·{' '}
                    <span className="text-slate-400">{hoveredEdge.bridgeDetails.mechanism}</span>
                  </div>
                </div>
              </Panel>
            )}
          </ReactFlow>
        </main>

        <SyllabusDrawer
          mode={mode}
          selectedTarget={selectedTargetId ? TITLE_BY_ID[selectedTargetId] ?? null : null}
          report={report}
          directDependents={directDependents}
          selectedEdge={selectedEdge}
          titleById={TITLE_BY_ID}
          watchedIds={watchedIds}
          strengthFilter={strengthFilter}
          onStrengthFilterChange={setStrengthFilter}
          onSelectTarget={handleSelectTarget}
          onClearEdge={() => setSelectedEdgeId(null)}
          onToggleWatched={handleToggleWatched}
          bubbleSnapshot={bubbleSnapshot}
          titles={TITLES}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <SyllabusCanvasApp />
    </ReactFlowProvider>
  );
}
