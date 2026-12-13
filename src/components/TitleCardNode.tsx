import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Check, Clapperboard, Sparkles, Tv } from 'lucide-react';
import { LANE_BY_ID } from '../data/lanes';
import { formatRuntime } from '../lib/graph';
import { NODE_HEIGHT, NODE_WIDTH } from '../lib/layout';
import type { TitleNode } from '../types/mcu';

export type NodeVisualStatus =
  | 'normal'
  | 'target'
  | 'direct'
  | 'indirect'
  | 'dimmed'
  | 'bubble-syllabus'
  | 'bubble-outbound'
  | 'bubble-outside';

export interface TitleCardNodeData extends Record<string, unknown> {
  titleData: TitleNode;
  status: NodeVisualStatus;
  depth?: number;
  directHint?: string;
  isWatched: boolean;
  isInspected: boolean;
  onSelect: (id: string) => void;
  onToggleWatched: (id: string) => void;
}

export type TitleFlowNode = Node<TitleCardNodeData, 'titleCard'>;

const TYPE_ICON = {
  film: Clapperboard,
  series: Tv,
  special: Sparkles,
};

export function TitleCardNode({ data }: NodeProps<TitleFlowNode>) {
  const {
    titleData,
    status,
    depth,
    directHint,
    isWatched,
    isInspected,
    onSelect,
    onToggleWatched,
  } = data;
  const lane = LANE_BY_ID[titleData.lane];
  const Icon = TYPE_ICON[titleData.type];

  const isDimmed = status === 'dimmed' || status === 'bubble-outside';
  const isTarget = status === 'target';
  const isDirect = status === 'direct';
  const isIndirect = status === 'indirect';
  const isOutbound = status === 'bubble-outbound';

  let ringClass = 'border-slate-700/80 bg-slate-900/95 hover:border-slate-500';
  if (isTarget) {
    ringClass =
      'border-rose-400 bg-slate-900 ring-2 ring-rose-500/40 shadow-[0_0_24px_rgba(244,63,94,0.35)]';
  } else if (isDirect) {
    ringClass =
      'border-amber-400/90 bg-slate-900/95 ring-1 ring-amber-400/30 shadow-[0_0_16px_rgba(251,191,36,0.2)]';
  } else if (isIndirect) {
    ringClass = 'border-sky-400/75 bg-slate-900/95 shadow-[0_0_12px_rgba(56,189,248,0.15)]';
  } else if (isOutbound) {
    ringClass = 'border-dashed border-teal-400/70 bg-slate-900/90';
  } else if (status === 'bubble-syllabus') {
    ringClass = 'border-slate-600 bg-slate-900/95 shadow-md';
  }

  if (isInspected && !isTarget) {
    ringClass += ' ring-2 ring-white/60 border-white/60';
  }

  return (
    <div
      onClick={() => onSelect(titleData.id)}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`group relative cursor-pointer rounded-xl border transition-all duration-200 select-none overflow-hidden ${ringClass} ${
        isDimmed ? 'opacity-25 grayscale-[65%] hover:opacity-75' : 'opacity-100'
      }`}
    >
      <div className="h-1 w-full" style={{ backgroundColor: lane.accentColor }} />

      <Handle
        id="top"
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-slate-900 !bg-slate-400 opacity-0"
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-slate-900 !bg-slate-400 opacity-0"
      />
      <Handle
        id="left-tgt"
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-slate-900 !bg-amber-400 opacity-0"
      />
      <Handle
        id="left-src"
        type="source"
        position={Position.Left}
        className="!h-2 !w-2 !border-slate-900 !bg-amber-400 opacity-0"
      />
      <Handle
        id="right-tgt"
        type="target"
        position={Position.Right}
        className="!h-2 !w-2 !border-slate-900 !bg-amber-400 opacity-0"
      />
      <Handle
        id="right-src"
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-slate-900 !bg-amber-400 opacity-0"
      />

      <div className="flex h-[calc(100%-4px)] flex-col justify-between px-3 py-2">
        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold uppercase tracking-wide border ${lane.badgeClass}`}
            >
              <Icon className="h-2.5 w-2.5" />
              {titleData.type}
            </span>
            <span className="font-mono text-slate-400">
              {titleData.releaseYear}
              {titleData.runtimeMinutes !== null ? ` · ${formatRuntime(titleData.runtimeMinutes)}` : ' · TBA'}
            </span>
          </div>

          <button
            type="button"
            title={isWatched ? 'Mark unwatched' : 'Mark as watched'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatched(titleData.id);
            }}
            className={`flex h-4 w-4 items-center justify-center rounded-full border transition ${
              isWatched
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-slate-600 bg-slate-800/70 text-transparent hover:border-slate-400'
            }`}
          >
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </button>
        </div>

        <div className="line-clamp-1 text-[13px] font-semibold leading-tight text-slate-100">
          {titleData.shortTitle ?? titleData.title}
        </div>

        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <span
            className={`truncate ${
              isDirect && directHint ? 'font-medium text-amber-300/90' : 'text-slate-400'
            }`}
            title={directHint ?? titleData.universeLabel}
          >
            {isDirect && directHint ? `↳ ${directHint}` : titleData.universeLabel}
          </span>

          {isTarget && (
            <span className="shrink-0 rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
              Target
            </span>
          )}
          {isDirect && (
            <span className="shrink-0 rounded-full bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
              Direct
            </span>
          )}
          {isIndirect && depth !== undefined && (
            <span className="shrink-0 rounded-full bg-sky-500/20 border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
              {depth} hops
            </span>
          )}
          {isOutbound && (
            <span className="shrink-0 rounded-full bg-teal-500/15 border border-teal-400/40 px-1.5 py-0.5 text-[9px] font-medium text-teal-300">
              Outbound
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
