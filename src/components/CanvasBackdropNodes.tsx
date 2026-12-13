import type { Node, NodeProps } from '@xyflow/react';
import type { LaneDefinition } from '../types/mcu';

export interface LaneBackdropData extends Record<string, unknown> {
  lane: LaneDefinition;
  width: number;
  height: number;
  isDualMcu?: boolean;
}

export type LaneBackdropNode = Node<LaneBackdropData, 'laneBackdrop'>;

export function LaneBackdrop({ data }: NodeProps<LaneBackdropNode>) {
  const { lane, width, height, isDualMcu } = data;
  const isMcu = lane.id === 'mcu';

  return (
    <div
      style={{ width, height }}
      className={`pointer-events-none relative rounded-2xl border ${
        isMcu
          ? 'border-rose-500/25 bg-rose-950/[0.08]'
          : 'border-slate-800/70 bg-slate-900/[0.22]'
      }`}
    >
      <div
        className={`flex flex-col gap-1 rounded-t-2xl border-b px-4 py-3 ${
          isMcu
            ? 'border-rose-500/30 bg-slate-950/90'
            : 'border-slate-800/80 bg-slate-950/85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-extrabold uppercase tracking-wider text-slate-100">
            {lane.label}
          </span>
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: lane.accentColor }}
          />
        </div>
        <span className="text-xs leading-snug text-slate-400">
          {lane.description}
        </span>
        {isMcu && isDualMcu && (
          <div className="mt-1 grid grid-cols-2 gap-2 border-t border-rose-500/20 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300/80">
            <span className="text-center">Films</span>
            <span className="text-center">Series &amp; Specials</span>
          </div>
        )}
      </div>
    </div>
  );
}

export interface YearBandData extends Record<string, unknown> {
  year: number;
  width: number;
  height: number;
  hasTitles: boolean;
  isEven: boolean;
  milestoneLabel?: string;
}

export type YearBandNode = Node<YearBandData, 'yearBand'>;

export function YearBand({ data }: NodeProps<YearBandNode>) {
  const { year, width, height, hasTitles, isEven, milestoneLabel } = data;

  return (
    <div
      style={{ width, height }}
      className={`pointer-events-none flex items-start border-t ${
        hasTitles
          ? isEven
            ? 'border-slate-800/60 bg-slate-900/[0.14]'
            : 'border-slate-800/60 bg-transparent'
          : 'border-slate-800/30 bg-slate-950/20'
      }`}
    >
      <div className="flex w-[88px] shrink-0 flex-col pt-2.5 pl-3 pr-2">
        <span
          className={`font-mono font-extrabold ${
            hasTitles ? 'text-base text-slate-200' : 'text-xs text-slate-600'
          }`}
        >
          {year}
        </span>
        {milestoneLabel && (
          <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-400">
            {milestoneLabel}
          </span>
        )}
      </div>
    </div>
  );
}
