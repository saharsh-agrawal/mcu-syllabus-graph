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
import { ArrowRight, ChevronRight, ListChecks, Map as MapIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BridgeEdge, type BridgeFlowEdge } from './components/BridgeEdge';
import {
  LaneBackdrop,
  YearBand,
  type LaneBackdropNode,
  type YearBandNode,
} from './components/CanvasBackdropNodes';
import { CanvasLegend } from './components/CanvasLegend';
import { SyllabusDrawer } from './components/SyllabusDrawer';
import { TitleCardNode, type NodeVisualStatus, type TitleFlowNode } from './components/TitleCardNode';
import { TopBar, type ExplorerMode } from './components/TopBar';
import { TutorialModal } from './components/TutorialModal';
import { EDGES } from './data/edges';
import { LANE_BY_ID } from './data/lanes';
import { TITLES, TITLE_BY_ID } from './data/titles';
import { formatRuntime, getBubbleAsOf, getDirectDependents, getPrerequisites } from './lib/graph';
import {
  computeFocusedLayout,
  computeTimelineLayout,
  hasIntermediateCardInColumn,
  NODE_HEIGHT,
  NODE_WIDTH,
  TOP_HEADER_HEIGHT,
} from './lib/layout';
import type { SyllabusScope } from './types/mcu';

type CanvasNode = TitleFlowNode | LaneBackdropNode | YearBandNode;
type MobileTab = 'map' | 'drawer';

const nodeTypes: NodeTypes = {
  titleCard: TitleCardNode,
  laneBackdrop: LaneBackdrop,
  yearBand: YearBand,
};

const edgeTypes: EdgeTypes = {
  bridgeEdge: BridgeEdge,
};

const WATCHED_STORAGE_KEY = 'mcu-syllabus-watched-v1';
const TUTORIAL_STORAGE_KEY = 'mcu-syllabus-tutorial-seen-v1';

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

function shouldShowInitialTutorial(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) !== 'true';
  } catch {
    return false;
  }
}

interface InitialUrlState {
  mode: ExplorerMode;
  targetId: string;
  scope: SyllabusScope;
  bubbleYear: number;
}

function getInitialUrlState(): InitialUrlState {
  const defaults: InitialUrlState = {
    mode: 'syllabus',
    targetId: 'deadpool-wolverine-2024',
    scope: 'balanced',
    bubbleYear: 2026,
  };
  if (typeof window === 'undefined') return defaults;

  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);

  let mode: ExplorerMode = defaults.mode;
  let targetId = defaults.targetId;
  let scope: SyllabusScope = defaults.scope;
  let bubbleYear = defaults.bubbleYear;

  if (pathname === '/bubble' || pathname === '/bubble/') {
    mode = 'bubble';
  } else if (pathname.startsWith('/syllabus/')) {
    const slug = pathname.replace(/^\/syllabus\//, '').replace(/\/$/, '');
    if (TITLE_BY_ID[slug]) {
      targetId = slug;
      mode = 'syllabus';
    }
  }

  const paramMode = params.get('mode');
  if (paramMode === 'bubble' || paramMode === 'syllabus') {
    mode = paramMode;
  }

  const paramTarget = params.get('target');
  if (paramTarget && TITLE_BY_ID[paramTarget]) {
    targetId = paramTarget;
  }

  const paramScope = params.get('scope');
  if (paramScope === 'core' || paramScope === 'balanced' || paramScope === 'full') {
    scope = paramScope;
  }

  const paramYear = Number(params.get('year'));
  if (Number.isInteger(paramYear) && paramYear >= 2008 && paramYear <= 2026) {
    bubbleYear = paramYear;
  }

  return { mode, targetId, scope, bubbleYear };
}

function SyllabusCanvasApp() {
  const { fitView } = useReactFlow();
  const initialUrl = useMemo(() => getInitialUrlState(), []);

  const [mode, setMode] = useState<ExplorerMode>(initialUrl.mode);
  const [selectedTargetId, setSelectedTargetId] = useState<string>(initialUrl.targetId);
  const [inspectedTitleId, setInspectedTitleId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [scope, setScope] = useState<SyllabusScope>(initialUrl.scope);
  const [bubbleYear, setBubbleYear] = useState<number>(initialUrl.bubbleYear);
  const [showInternalMcuOnMap, setShowInternalMcuOnMap] = useState<boolean>(false);
  const [watchedIds, setWatchedIds] = useState<Set<string>>(() => loadWatchedIds());
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => shouldShowInitialTutorial());
  const [mobileTab, setMobileTab] = useState<MobileTab>('map');

  // Keep shareable URL synced cleanly with current view state
  useEffect(() => {
    try {
      const nextUrl =
        mode === 'bubble'
          ? `/bubble${bubbleYear !== 2026 ? `?year=${bubbleYear}` : ''}`
          : `/syllabus/${selectedTargetId}${scope !== 'balanced' ? `?scope=${scope}` : ''}`;
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // Ignore history API restrictions
    }
  }, [mode, selectedTargetId, scope, bubbleYear]);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify([...watchedIds]));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchedIds]);

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const targetTitle = TITLE_BY_ID[selectedTargetId] ?? TITLES[0];

  const report = useMemo(() => {
    return getPrerequisites(targetTitle.id, TITLES, EDGES, { scope })!;
  }, [targetTitle.id, scope]);

  const directDependents = useMemo(() => {
    return getDirectDependents(targetTitle.id, TITLES, EDGES);
  }, [targetTitle.id]);

  const bubbleSnapshot = useMemo(
    () => getBubbleAsOf(bubbleYear, TITLES, EDGES),
    [bubbleYear],
  );

  // Clean separation:
  // - 'syllabus' renders ONLY the focused prerequisite tree for targetTitle + scope
  // - 'bubble' renders the full 1998-2026 5-lane timeline controlled purely by bubbleYear
  const visibleTitles = useMemo(() => {
    if (mode === 'syllabus') {
      return TITLES.filter((t) => report.subgraphNodeIds.has(t.id));
    }
    return TITLES;
  }, [mode, report]);

  const layout = useMemo(() => {
    if (mode === 'syllabus') {
      return computeFocusedLayout(
        TITLES,
        EDGES,
        report.subgraphNodeIds,
        report.subgraphEdgeIds,
      );
    }
    return computeTimelineLayout(TITLES, EDGES);
  }, [mode, report]);

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null;
    const found = EDGES.find((e) => e.id === selectedEdgeId) ?? null;
    if (!found) return null;
    if (mode === 'syllabus' && !report.subgraphEdgeIds.has(found.id)) return null;
    return found;
  }, [selectedEdgeId, mode, report]);

  const hoveredEdge = useMemo(() => {
    if (!hoveredEdgeId) return null;
    return EDGES.find((e) => e.id === hoveredEdgeId) ?? null;
  }, [hoveredEdgeId]);

  const inspectedTitle = useMemo(() => {
    if (!inspectedTitleId) return null;
    return TITLE_BY_ID[inspectedTitleId] ?? null;
  }, [inspectedTitleId]);

  const handleToggleWatched = useCallback((id: string) => {
    setWatchedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSetTarget = useCallback((id: string) => {
    setSelectedTargetId(id);
    setInspectedTitleId(null);
    setSelectedEdgeId(null);
    setMode('syllabus');
  }, []);

  const handleInspectTitle = useCallback((id: string | null) => {
    setInspectedTitleId(id);
    if (id !== null) {
      setSelectedEdgeId(null);
    }
  }, []);

  const handleModeChange = useCallback((nextMode: ExplorerMode) => {
    setMode(nextMode);
    setSelectedEdgeId(null);
    setInspectedTitleId(null);
  }, []);

  const depthByNodeId = useMemo(() => {
    const map = new Map<string, number>();
    const directHintMap = new Map<string, string>();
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

      if (mode === 'bubble') {
        if (t.releaseYear > bubbleYear) {
          status = 'bubble-outside';
        } else if (bubbleSnapshot.syllabusNodeIds.has(t.id)) {
          status = 'bubble-syllabus';
        } else if (bubbleSnapshot.outboundOnlyNodeIds.has(t.id)) {
          status = 'bubble-outbound';
        } else {
          status = 'bubble-outside';
        }
      } else if (t.id === report.target.id) {
        status = 'target';
      } else {
        const d = depthByNodeId.depthMap.get(t.id);
        if (d === 1) status = 'direct';
        else if (d !== undefined && d >= 2) status = 'indirect';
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
          depth: mode === 'syllabus' ? depthByNodeId.depthMap.get(t.id) : undefined,
          directHint: mode === 'syllabus' ? depthByNodeId.directHintMap.get(t.id) : undefined,
          isWatched: watchedIds.has(t.id),
          isInspected: t.id === inspectedTitleId,
          onSelect: handleInspectTitle,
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
    bubbleYear,
    bubbleSnapshot,
    report,
    depthByNodeId,
    watchedIds,
    inspectedTitleId,
    handleInspectTitle,
    handleToggleWatched,
  ]);

  const edges: BridgeFlowEdge[] = useMemo(() => {
    const visibleEdges = EDGES.filter((e) => {
      if (mode === 'syllabus') {
        return report.subgraphEdgeIds.has(e.id);
      }
      if (!showInternalMcuOnMap) {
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

      if (mode === 'bubble') {
        const active = bubbleSnapshot.connectedEdgeIds.has(e.id);
        isHighlighted = active && isCrossLane;
        isDimmed = !active;
      } else {
        isHighlighted = true;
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
    mode,
    report,
    showInternalMcuOnMap,
    layout.positions,
    bubbleSnapshot,
    selectedEdgeId,
    hoveredEdgeId,
  ]);

  const handleFitView = useCallback(() => {
    const titleOnlyNodes = visibleTitles.map((t) => ({ id: t.id })) as Node[];
    fitView({ nodes: titleOnlyNodes, padding: 0.12, duration: 400 });
  }, [visibleTitles, fitView]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const titleOnlyNodes = visibleTitles.map((t) => ({ id: t.id })) as Node[];
      if (titleOnlyNodes.length > 0) {
        fitView({ nodes: titleOnlyNodes, padding: 0.12, duration: 350 });
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTargetId, mode, scope, mobileTab]);

  const hoveredFrom = hoveredEdge ? TITLE_BY_ID[hoveredEdge.from] : null;
  const hoveredTo = hoveredEdge ? TITLE_BY_ID[hoveredEdge.to] : null;
  const edgeFrom = selectedEdge ? TITLE_BY_ID[selectedEdge.from] : null;
  const edgeTo = selectedEdge ? TITLE_BY_ID[selectedEdge.to] : null;

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-950 text-slate-100">
      <TopBar
        titles={TITLES}
        mode={mode}
        onModeChange={handleModeChange}
        selectedTargetId={selectedTargetId}
        onSelectTarget={handleSetTarget}
        bubbleYear={bubbleYear}
        onBubbleYearChange={setBubbleYear}
        bubbleSnapshot={bubbleSnapshot}
        showInternalMcuOnMap={showInternalMcuOnMap}
        onToggleInternalMcuOnMap={setShowInternalMcuOnMap}
        onFitView={handleFitView}
        onOpenTutorial={() => setTutorialOpen(true)}
        watchedCount={watchedIds.size}
      />

      {/* Mobile View Switcher (< lg screens) */}
      <div className="flex shrink-0 border-b border-slate-800 bg-slate-950 px-3 py-1.5 lg:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
              mobileTab === 'map'
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Interactive Graph
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('drawer')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
              mobileTab === 'drawer'
                ? 'bg-rose-500 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            {mode === 'bubble'
              ? `Bubble (${bubbleSnapshot.externalPulledCount})`
              : `Syllabus (${report.totalTitles})`}
          </button>
        </div>
      </div>

      {/* Main Responsive Workspace */}
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Interactive Canvas (Always keeps real dimensions so React Flow never gets 0x0 on mobile tab switches) */}
        <main
          className={`min-h-0 flex-1 bg-slate-950 ${
            mobileTab === 'map'
              ? 'relative flex'
              : 'invisible pointer-events-none absolute inset-0 flex lg:visible lg:pointer-events-auto lg:relative'
          }`}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={0.1}
            maxZoom={1.75}
            nodesDraggable={false}
            nodesConnectable={false}
            onEdgeClick={(_, edge) => {
              setSelectedEdgeId(edge.id);
              setInspectedTitleId(null);
            }}
            onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
            onEdgeMouseLeave={() => setHoveredEdgeId(null)}
            onPaneClick={() => {
              setSelectedEdgeId(null);
              setInspectedTitleId(null);
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={28}
              size={1}
              color="#1e293b"
            />
            <Controls position="bottom-right" showInteractive={false} />
            <div className="hidden sm:block">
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
            </div>
            <Panel position="bottom-left" className="hidden sm:block">
              <CanvasLegend />
            </Panel>

            {/* Desktop steady edge hover tooltip */}
            {hoveredEdge && hoveredFrom && hoveredTo && (
              <Panel position="bottom-center" className="hidden lg:block">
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

          {/* Mobile quick preview card when user taps a node or line on Graph view */}
          {(inspectedTitle || (selectedEdge && edgeFrom && edgeTo)) && (
            <div className="absolute bottom-3 left-3 right-14 z-20 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md lg:hidden">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-white">
                    {selectedEdge && edgeFrom && edgeTo
                      ? `${edgeFrom.shortTitle ?? edgeFrom.title} → ${edgeTo.shortTitle ?? edgeTo.title}`
                      : `${inspectedTitle!.title} (${inspectedTitle!.releaseYear})`}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-300">
                    {selectedEdge
                      ? selectedEdge.bridgeDetails.summary
                      : `${formatRuntime(inspectedTitle!.runtimeMinutes)} · ${inspectedTitle!.tagline}`}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss preview"
                  onClick={() => {
                    setSelectedEdgeId(null);
                    setInspectedTitleId(null);
                  }}
                  className="shrink-0 rounded p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileTab('drawer')}
                  className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-100"
                >
                  Open Details
                  <ChevronRight className="h-3 w-3" />
                </button>
                {inspectedTitle && inspectedTitle.id !== targetTitle.id && (
                  <button
                    type="button"
                    onClick={() => handleSetTarget(inspectedTitle.id)}
                    className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Explore Its Syllabus
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Drawer (Full height on mobile when mobileTab==='drawer', side panel on desktop) */}
        <div
          className={`relative z-10 min-h-0 flex-1 lg:flex-none lg:flex ${
            mobileTab === 'drawer' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <SyllabusDrawer
            mode={mode}
            targetTitle={targetTitle}
            report={report}
            directDependents={directDependents}
            inspectedTitle={inspectedTitle}
            selectedEdge={selectedEdge}
            titleById={TITLE_BY_ID}
            watchedIds={watchedIds}
            scope={scope}
            onScopeChange={setScope}
            onInspectTitle={handleInspectTitle}
            onSetTarget={handleSetTarget}
            onClearEdge={() => setSelectedEdgeId(null)}
            onToggleWatched={handleToggleWatched}
            bubbleSnapshot={bubbleSnapshot}
            titles={TITLES}
          />
        </div>
      </div>

      <TutorialModal open={tutorialOpen} onClose={handleCloseTutorial} />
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
