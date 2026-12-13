import {
  ArrowRight,
  Check,
  Clock,
  Compass,
  Film,
  GitCommitHorizontal,
  Layers,
  Link2,
  ListChecks,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { LANE_BY_ID, LANES } from '../data/lanes';
import { formatRuntime } from '../lib/graph';
import type {
  BubbleSnapshot,
  DependencyEdge,
  EdgeStrength,
  PrerequisiteEntry,
  PrerequisiteReport,
  SyllabusScope,
  TitleNode,
} from '../types/mcu';
import type { ExplorerMode } from './TopBar';

interface SyllabusDrawerProps {
  mode: ExplorerMode;
  targetTitle: TitleNode;
  report: PrerequisiteReport;
  directDependents: Array<{ node: TitleNode; edge: DependencyEdge }>;
  inspectedTitle: TitleNode | null;
  selectedEdge: DependencyEdge | null;
  titleById: Record<string, TitleNode>;
  watchedIds: Set<string>;
  scope: SyllabusScope;
  onScopeChange: (scope: SyllabusScope) => void;
  onInspectTitle: (id: string | null) => void;
  onSetTarget: (id: string) => void;
  onClearEdge: () => void;
  onToggleWatched: (id: string) => void;
  bubbleSnapshot: BubbleSnapshot;
  titles: TitleNode[];
}

type DrawerTab = 'depth' | 'watch_order' | 'forward';

const STRENGTH_BADGE: Record<EdgeStrength, string> = {
  essential: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
  recommended: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
  cameo: 'bg-teal-500/15 text-teal-200 border-teal-400/40',
};

const LINK_LABEL: Record<DependencyEdge['linkType'], string> = {
  sequel: 'Direct Sequel',
  mcu_thread: 'MCU Story Thread',
  multiverse_bridge: 'Multiverse Bridge',
  canon_bridge: 'Canon Bridge',
  post_credits: 'Post-Credits Hook',
  cameo_nod: 'Cameo / Nod',
};

const SCOPE_DESCRIPTION: Record<SyllabusScope, string> = {
  core: 'Plot-essential backbone only (≥ 50% relevance score)',
  balanced: 'Truncated by relevance decay — keeps bridges, trims distant 5+ hop setups',
  full: 'Complete recursive chain — every indirect prequel all the way back',
};

export function SyllabusDrawer({
  mode,
  targetTitle,
  report,
  directDependents,
  inspectedTitle,
  selectedEdge,
  titleById,
  watchedIds,
  scope,
  onScopeChange,
  onInspectTitle,
  onSetTarget,
  onClearEdge,
  onToggleWatched,
  bubbleSnapshot,
  titles,
}: SyllabusDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('depth');
  const [hideWatched, setHideWatched] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyShareLink = () => {
    try {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const edgeFrom = selectedEdge ? titleById[selectedEdge.from] : null;
  const edgeTo = selectedEdge ? titleById[selectedEdge.to] : null;

  const inspectedEntry = inspectedTitle
    ? report.allAncestors.find((a) => a.node.id === inspectedTitle.id) ?? null
    : null;

  const targetMinutes = targetTitle.runtimeMinutes ?? 0;
  const prereqMinutes = report.knownRuntimeMinutes;
  const multiplier =
    targetMinutes > 0 && prereqMinutes > 0
      ? (prereqMinutes / targetMinutes).toFixed(1)
      : null;

  const filteredWatchList = report.allAncestors.filter(
    (entry) => !hideWatched || !watchedIds.has(entry.node.id),
  );

  const remainingMinutes = report.allAncestors
    .filter((entry) => !watchedIds.has(entry.node.id))
    .reduce((sum, entry) => sum + (entry.node.runtimeMinutes ?? 0), 0);

  const watchedInSyllabus = report.allAncestors.filter((entry) =>
    watchedIds.has(entry.node.id),
  ).length;

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden bg-slate-950/95 lg:w-[420px] lg:border-l lg:border-slate-800/90">
      {/* 1. Selected Edge Bridge Inspector (Top Card when an edge line is clicked) */}
      {selectedEdge && edgeFrom && edgeTo && (
        <div className="shrink-0 border-b border-amber-500/30 bg-gradient-to-b from-amber-500/10 to-slate-950 p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Link2 className="h-3.5 w-3.5" />
              {LINK_LABEL[selectedEdge.linkType]}
              <span className="text-slate-400">
                · {edgeTo.releaseYear - edgeFrom.releaseYear}-yr gap
              </span>
            </div>
            <button
              type="button"
              onClick={onClearEdge}
              aria-label="Close bridge inspector"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-white">
            <button
              type="button"
              onClick={() => onInspectTitle(edgeFrom.id)}
              className="rounded bg-slate-800 px-2 py-0.5 hover:bg-slate-700"
            >
              {edgeFrom.shortTitle ?? edgeFrom.title} ({edgeFrom.releaseYear})
            </button>
            <ArrowRight className="h-3.5 w-3.5 text-amber-400" />
            <button
              type="button"
              onClick={() => onInspectTitle(edgeTo.id)}
              className="rounded bg-slate-800 px-2 py-0.5 hover:bg-slate-700"
            >
              {edgeTo.shortTitle ?? edgeTo.title} ({edgeTo.releaseYear})
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            {selectedEdge.bridgeDetails.summary}
          </p>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {selectedEdge.bridgeDetails.characters.map((char) => (
              <span
                key={char}
                className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200"
              >
                {char}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 2. Inspected Node Card (when user taps a card without replacing Target) */}
      {inspectedTitle && (inspectedTitle.id !== targetTitle.id || mode === 'bubble') && (
        <div className="shrink-0 border-b border-sky-500/30 bg-gradient-to-b from-sky-500/10 to-slate-950 p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                    LANE_BY_ID[inspectedTitle.lane].badgeClass
                  }`}
                >
                  {inspectedTitle.universeLabel}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {inspectedTitle.releaseYear} · {formatRuntime(inspectedTitle.runtimeMinutes)}
                </span>
              </div>
              <h3 className="mt-1 text-sm font-bold text-white">{inspectedTitle.title}</h3>
            </div>

            <button
              type="button"
              onClick={() => onInspectTitle(null)}
              aria-label="Close inspected title"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {inspectedEntry?.viaEdges[0]?.bridgeDetails.summary ?? inspectedTitle.tagline}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            {inspectedEntry ? (
              <span className="text-[11px] text-sky-300">
                Relevance: <span className="font-mono font-bold">{Math.round(inspectedEntry.relevanceScore * 100)}%</span>{' '}
                · {inspectedEntry.depth === 1 ? 'Direct' : `${inspectedEntry.depth} hops`}
              </span>
            ) : mode === 'bubble' ? (
              <span className="text-[11px] text-slate-400">
                {bubbleSnapshot.syllabusNodeIds.has(inspectedTitle.id)
                  ? 'Inside MCU Syllabus Bubble'
                  : bubbleSnapshot.outboundOnlyNodeIds.has(inspectedTitle.id)
                    ? 'Outbound Spin-off Only'
                    : 'Outside MCU Bubble'}
              </span>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => onSetTarget(inspectedTitle.id)}
              className="flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-400"
            >
              <Compass className="h-3 w-3" />
              Explore Its Syllabus
            </button>
          </div>
        </div>
      )}

      {/* 3. Main Mode Content: Bubble Overview OR Syllabus Explorer */}
      {mode === 'bubble' ? (
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
          <BubbleOverviewPanels
            bubbleSnapshot={bubbleSnapshot}
            titles={titles}
            onInspectTitle={onInspectTitle}
            onSetTarget={onSetTarget}
          />
        </div>
      ) : (
        <>
          <div className="shrink-0 border-b border-slate-800 p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      LANE_BY_ID[targetTitle.lane].badgeClass
                    }`}
                  >
                    {targetTitle.universeLabel}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {targetTitle.releaseDate} · {formatRuntime(targetTitle.runtimeMinutes)}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-white">{targetTitle.title}</h2>
                <p className="mt-0.5 text-xs text-slate-400">{targetTitle.tagline}</p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleWatched(targetTitle.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    watchedIds.has(targetTitle.id)
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {watchedIds.has(targetTitle.id) ? '✓ Watched' : 'Mark Watched'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  title="Copy shareable link to this syllabus"
                  className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3 w-3" />
                      Share
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Syllabus Stats Card */}
            <div className="mt-3 rounded-xl border border-rose-500/25 bg-gradient-to-r from-rose-500/10 via-slate-900 to-amber-500/10 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    Watch Syllabus ({scope === 'core' ? 'Core' : scope === 'balanced' ? 'Recommended' : 'Full'})
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white">
                      {report.totalTitles}
                    </span>
                    <span className="text-xs text-slate-300">
                      prior {report.totalTitles === 1 ? 'title' : 'titles'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-sm font-bold text-amber-300">
                      {formatRuntime(report.knownRuntimeMinutes)}
                    </span>
                  </div>
                </div>
                {multiplier && (
                  <div className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-1 text-right">
                    <div className="font-mono text-xs font-bold text-amber-200">
                      {multiplier}×
                    </div>
                    <div className="text-[9px] text-amber-300/80">syllabus ratio</div>
                  </div>
                )}
              </div>

              {report.totalTitles > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {LANES.map((lane) => {
                    const count = report.laneBreakdown[lane.id];
                    if (count === 0) return null;
                    return (
                      <span
                        key={lane.id}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${lane.badgeClass}`}
                      >
                        {lane.shortLabel}: {count}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Relevance Decay Scope Switcher */}
            <div className="mt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300">
                  <SlidersHorizontal className="h-3 w-3 text-amber-400" />
                  Syllabus depth:
                </span>
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px]">
                  {(
                    [
                      { id: 'core', label: 'Core' },
                      { id: 'balanced', label: 'Recommended' },
                      { id: 'full', label: 'Full Recursive' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onScopeChange(opt.id)}
                      className={`rounded-md px-2 py-1 font-medium transition ${
                        scope === opt.id
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-[10px] text-slate-500">{SCOPE_DESCRIPTION[scope]}</p>
            </div>

            {/* Tabs */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setTab('depth')}
                className={`flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
                  tab === 'depth'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="h-3 w-3" />
                Depth ({report.totalTitles})
              </button>
              <button
                type="button"
                onClick={() => setTab('watch_order')}
                className={`flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
                  tab === 'watch_order'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListChecks className="h-3 w-3" />
                Checklist
              </button>
              <button
                type="button"
                onClick={() => setTab('forward')}
                className={`flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
                  tab === 'forward'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <GitCommitHorizontal className="h-3 w-3" />
                Pulled By ({directDependents.length})
              </button>
            </div>
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
            {tab === 'depth' && (
              <>
                {report.totalTitles === 0 ? (
                  <EmptyNote text="No prerequisites under this depth filter—a clean starting point!" />
                ) : (
                  <>
                    <PrerequisiteSection
                      title={`Direct Prerequisites (${report.direct.length})`}
                      subtitle="Directly bridged or continued by this title"
                      entries={report.direct}
                      watchedIds={watchedIds}
                      onInspectTitle={onInspectTitle}
                      onToggleWatched={onToggleWatched}
                    />
                    {report.indirect.length > 0 && (
                      <PrerequisiteSection
                        title={`Indirect Recursive Syllabus (${report.indirect.length})`}
                        subtitle="Pulled in via direct prerequisites (ordered by release)"
                        entries={report.indirect}
                        watchedIds={watchedIds}
                        onInspectTitle={onInspectTitle}
                        onToggleWatched={onToggleWatched}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {tab === 'watch_order' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs">
                  <div>
                    <div className="font-medium text-slate-200">
                      {watchedInSyllabus} / {report.totalTitles} completed
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      Remaining: {formatRuntime(remainingMinutes)}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={hideWatched}
                      onChange={(e) => setHideWatched(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-800 accent-emerald-500"
                    />
                    Hide watched
                  </label>
                </div>

                {filteredWatchList.length === 0 ? (
                  <EmptyNote
                    text={
                      report.totalTitles === 0
                        ? 'No prerequisites required.'
                        : 'You have checked off every prerequisite in this syllabus!'
                    }
                  />
                ) : (
                  <div className="space-y-1.5">
                    {filteredWatchList.map((entry, idx) => {
                      const isDone = watchedIds.has(entry.node.id);
                      const lane = LANE_BY_ID[entry.node.lane];
                      return (
                        <div
                          key={entry.node.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                            isDone
                              ? 'border-emerald-500/25 bg-emerald-500/[0.05] opacity-75'
                              : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => onToggleWatched(entry.node.id)}
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                                isDone
                                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                                  : 'border-slate-600 bg-slate-800 text-transparent hover:border-slate-400'
                              }`}
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectTitle(entry.node.id)}
                              className="min-w-0 text-left"
                            >
                              <div className="truncate text-xs font-semibold text-slate-100 hover:underline">
                                {idx + 1}. {entry.node.title}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {entry.node.releaseYear} · {formatRuntime(entry.node.runtimeMinutes)} ·{' '}
                                <span style={{ color: lane.accentColor }}>{lane.shortLabel}</span>
                              </div>
                            </button>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {Math.round(entry.relevanceScore * 100)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'forward' && (
              <div className="space-y-2">
                {directDependents.length === 0 ? (
                  <EmptyNote text="No later titles in this dataset directly depend on this one yet." />
                ) : (
                  directDependents.map(({ node, edge }) => {
                    const lane = LANE_BY_ID[node.lane];
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onSetTarget(node.id)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-left transition hover:border-slate-600"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-100">
                            {node.title} ({node.releaseYear})
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${lane.badgeClass}`}
                          >
                            {lane.shortLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          {edge.bridgeDetails.summary}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function PrerequisiteSection({
  title,
  subtitle,
  entries,
  watchedIds,
  onInspectTitle,
  onToggleWatched,
}: {
  title: string;
  subtitle: string;
  entries: PrerequisiteEntry[];
  watchedIds: Set<string>;
  onInspectTitle: (id: string) => void;
  onToggleWatched: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h3>
        <p className="text-[11px] text-slate-500">{subtitle}</p>
      </div>
      <div className="space-y-2">
        {entries.map((entry) => {
          const lane = LANE_BY_ID[entry.node.lane];
          const isDone = watchedIds.has(entry.node.id);
          const primaryEdge = entry.viaEdges[0];

          return (
            <div
              key={entry.node.id}
              className="rounded-xl border border-slate-800/90 bg-slate-900/65 p-2.5 transition hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectTitle(entry.node.id)}
                  className="min-w-0 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-100 hover:text-rose-300">
                      {entry.node.title}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ({entry.node.releaseYear})
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${lane.badgeClass}`}
                    >
                      {lane.shortLabel}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-medium ${
                        STRENGTH_BADGE[entry.effectiveStrength]
                      }`}
                    >
                      {entry.effectiveStrength}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {Math.round(entry.relevanceScore * 100)}% ·{' '}
                      {formatRuntime(entry.node.runtimeMinutes)}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  title={isDone ? 'Mark unwatched' : 'Mark watched'}
                  onClick={() => onToggleWatched(entry.node.id)}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                    isDone
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                      : 'border-slate-700 bg-slate-800 text-transparent hover:border-slate-500'
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </button>
              </div>

              {primaryEdge && (
                <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                  {primaryEdge.bridgeDetails.summary}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BubbleOverviewPanels({
  bubbleSnapshot,
  titles,
  onInspectTitle,
  onSetTarget,
}: {
  bubbleSnapshot: BubbleSnapshot;
  titles: TitleNode[];
  onInspectTitle: (id: string) => void;
  onSetTarget: (id: string) => void;
}) {
  const outsideTitles = titles.filter((t) => !bubbleSnapshot.connectedNodeIds.has(t.id));
  const outboundTitles = titles.filter((t) => bubbleSnapshot.outboundOnlyNodeIds.has(t.id));

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <Sparkles className="h-4 w-4" />
          Bubble Snapshot ({bubbleSnapshot.asOfYear})
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          As of {bubbleSnapshot.asOfYear}, the MCU has pulled{' '}
          <span className="font-semibold text-white">{bubbleSnapshot.externalPulledCount}</span>{' '}
          non-MCU titles backward into its syllabus (earliest:{' '}
          <span className="font-mono text-amber-300">
            {bubbleSnapshot.earliestExternalYear ?? 2008}
          </span>
          ), totaling{' '}
          <span className="font-mono text-emerald-300">
            {formatRuntime(bubbleSnapshot.totalMinutesInSyllabus)}
          </span>{' '}
          of runtime.
        </p>
        <p className="mt-2 text-[11px] text-slate-400">
          Tap any card or colored bridge line on the map to inspect how it entered the bubble.
        </p>
      </div>

      <div className="rounded-xl border border-teal-500/30 bg-teal-500/[0.06] p-3.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-300">
          Outbound-Only Spin-Offs ({outboundTitles.length})
        </h3>
        <p className="mt-1 text-[11px] text-slate-400">
          Borrowed FROM the MCU without an MCU project pulling them back as of{' '}
          {bubbleSnapshot.asOfYear}:
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {outboundTitles.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onInspectTitle(t.id)}
              onDoubleClick={() => onSetTarget(t.id)}
              className="rounded-md border border-teal-500/40 bg-slate-900 px-2 py-0.5 text-[11px] text-teal-200 hover:bg-teal-500/20"
            >
              {t.shortTitle ?? t.title} ({t.releaseYear})
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Outside the Bubble ({outsideTitles.length})
        </h3>
        <p className="mt-1 text-[11px] text-slate-500">
          Unreleased by {bubbleSnapshot.asOfYear} or standalone spin-offs with zero MCU bridge edges
          (e.g., Madame Web, Kraven, New Mutants):
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {outsideTitles.slice(0, 14).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onInspectTitle(t.id)}
              className="rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-400 hover:text-slate-200"
            >
              {t.shortTitle ?? t.title} ({t.releaseYear})
            </button>
          ))}
          {outsideTitles.length > 14 && (
            <span className="px-1 py-0.5 text-[11px] text-slate-500">
              +{outsideTitles.length - 14} more
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
      <Film className="h-4 w-4 shrink-0 text-slate-500" />
      <span>{text}</span>
    </div>
  );
}
