import { Clock, Eye, GitBranch, HelpCircle, Layers, Maximize2, Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LANE_BY_ID } from '../data/lanes';
import { formatRuntime } from '../lib/graph';
import type { BubbleSnapshot, TitleNode } from '../types/mcu';

export type ExplorerMode = 'syllabus' | 'bubble';

interface TopBarProps {
  titles: TitleNode[];
  mode: ExplorerMode;
  onModeChange: (mode: ExplorerMode) => void;
  selectedTargetId: string;
  onSelectTarget: (id: string) => void;
  bubbleYear: number;
  onBubbleYearChange: (year: number) => void;
  bubbleSnapshot: BubbleSnapshot;
  showInternalMcuOnMap: boolean;
  onToggleInternalMcuOnMap: (show: boolean) => void;
  onFitView: () => void;
  onOpenTutorial: () => void;
  watchedCount: number;
}

const PRESETS = [
  { id: 'deadpool-wolverine-2024', label: 'Deadpool & Wolverine' },
  { id: 'spider-man-nwh-2021', label: 'SM: No Way Home' },
  { id: 'daredevil-born-again-s2-2026', label: 'Born Again S2' },
  { id: 'spider-man-brand-new-day-2026', label: 'SM: Brand New Day' },
  { id: 'avengers-doomsday-2026', label: 'Avengers: Doomsday' },
];

const BUBBLE_MILESTONES = [
  { year: 2008, label: '2008 Iron Man' },
  { year: 2018, label: '2018 IW' },
  { year: 2019, label: '2019 Endgame' },
  { year: 2021, label: '2021 NWH' },
  { year: 2024, label: '2024 DP & W' },
  { year: 2026, label: '2026 Doomsday' },
];

export function TopBar({
  titles,
  mode,
  onModeChange,
  selectedTargetId,
  onSelectTarget,
  bubbleYear,
  onBubbleYearChange,
  bubbleSnapshot,
  showInternalMcuOnMap,
  onToggleInternalMcuOnMap,
  onFitView,
  onOpenTutorial,
  watchedCount,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const selectedTitle = useMemo(
    () => titles.find((t) => t.id === selectedTargetId) ?? null,
    [titles, selectedTargetId],
  );

  const filteredTitles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...titles].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    if (!q) return sorted;
    return sorted.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.universeLabel.toLowerCase().includes(q) ||
        String(t.releaseYear).includes(q),
    );
  }, [titles, query]);

  return (
    <header className="relative z-30 flex flex-col gap-2 border-b border-slate-800/90 bg-slate-950/95 px-3 py-2 backdrop-blur-md sm:px-4 sm:py-2.5">
      {/* Row 1: Brand + Mode Switcher + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 text-slate-950 shadow-lg shadow-rose-500/20 sm:h-8 sm:w-8">
            <GitBranch className="h-3.5 w-3.5 stroke-[2.5] sm:h-4 sm:w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xs font-bold tracking-tight text-white sm:text-sm">
                MCU Syllabus Graph
              </h1>
              <span className="hidden rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300 md:inline-block">
                {titles.length} Bridge Titles
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 sm:block">
              Clean prerequisite trees &amp; backward universe growth (1998–2026)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Clean 2-mode separation */}
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => onModeChange('syllabus')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition sm:px-2.5 sm:text-xs ${
                mode === 'syllabus'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Syllabus</span>
              <span className="hidden sm:inline">Explorer</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('bubble')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition sm:px-2.5 sm:text-xs ${
                mode === 'bubble'
                  ? 'bg-amber-500 text-slate-950 shadow-sm font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Bubble</span>
              <span className="hidden sm:inline">Timeline</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onFitView}
            title="Fit graph to view"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 sm:px-2.5 sm:text-xs"
          >
            <Maximize2 className="h-3 w-3 sm:hidden" />
            <span className="hidden sm:inline">Fit View</span>
          </button>

          <button
            type="button"
            onClick={onOpenTutorial}
            title="How it works"
            aria-label="Open quick tutorial"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-500 hover:text-white sm:text-xs"
          >
            <HelpCircle className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden md:inline">Guide</span>
          </button>

          <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300 lg:flex">
            <Eye className="h-3.5 w-3.5 text-emerald-400" />
            <span>{watchedCount} watched</span>
          </div>
        </div>
      </div>

      {/* Row 2: Mode-specific controls */}
      {mode === 'syllabus' ? (
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={
                dropdownOpen
                  ? query
                  : selectedTitle
                    ? `${selectedTitle.title} (${selectedTitle.releaseYear})`
                    : query
              }
              placeholder="Choose a movie or series season..."
              onFocus={() => {
                setDropdownOpen(true);
                setQuery('');
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
            />
            {dropdownOpen && (
              <button
                type="button"
                aria-label="Close search"
                onClick={() => {
                  setQuery('');
                  setDropdownOpen(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {dropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setDropdownOpen(false)}
                />
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-2xl">
                  {filteredTitles.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-slate-400">No matching titles.</div>
                  ) : (
                    filteredTitles.map((t) => {
                      const lane = LANE_BY_ID[t.lane];
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onSelectTarget(t.id);
                            setQuery('');
                            setDropdownOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                            t.id === selectedTargetId
                              ? 'bg-rose-500/20 text-rose-100'
                              : 'text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{t.title}</div>
                            <div className="text-[10px] text-slate-400">
                              {t.releaseYear} · {t.universeLabel}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${lane.badgeClass}`}
                          >
                            {lane.shortLabel}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          {/* Swipeable preset strip on mobile, clean wrap on desktop */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="flex shrink-0 items-center gap-1 text-[11px] text-slate-400">
              <Sparkles className="h-3 w-3 text-amber-400" />
              Try:
            </span>
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectTarget(preset.id)}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  selectedTargetId === preset.id
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-amber-300 sm:text-xs">
                MCU Bubble as of:
              </span>
              <span className="rounded-md bg-amber-500 px-2 py-0.5 font-mono text-xs font-bold text-slate-950">
                {bubbleYear}
              </span>
            </div>

            <input
              type="range"
              min={2008}
              max={2026}
              step={1}
              value={bubbleYear}
              onChange={(e) => onBubbleYearChange(Number(e.target.value))}
              className="h-1.5 w-32 cursor-pointer accent-amber-400 sm:w-48"
            />

            <div className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto pb-0.5 sm:w-auto sm:pb-0">
              {BUBBLE_MILESTONES.map((m) => (
                <button
                  key={m.year}
                  type="button"
                  onClick={() => onBubbleYearChange(m.year)}
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                    bubbleYear === m.year
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:gap-2 sm:text-[11px]">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-slate-300">
              <input
                type="checkbox"
                checked={showInternalMcuOnMap}
                onChange={(e) => onToggleInternalMcuOnMap(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 accent-rose-500"
              />
              MCU internal lines
            </label>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1">
              <span className="text-slate-400">Oldest: </span>
              <span className="font-mono font-bold text-amber-300">
                {bubbleSnapshot.earliestExternalYear ?? 2008}
              </span>
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1">
              <span className="text-slate-400">Pulled: </span>
              <span className="font-mono font-bold text-rose-300">
                {bubbleSnapshot.externalPulledCount}
              </span>
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1">
              <span className="text-slate-400">Time: </span>
              <span className="font-mono font-bold text-emerald-300">
                {formatRuntime(bubbleSnapshot.totalMinutesInSyllabus)}
              </span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
