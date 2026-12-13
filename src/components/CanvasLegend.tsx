import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

export function CanvasLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] text-slate-300 shadow-xl backdrop-blur-md">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 font-semibold text-slate-200"
      >
        <span>Edge &amp; Bridge Legend</span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-amber-400" />
            <span>Multiverse Bridge</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-purple-400" />
            <span>TV Canon Bridge</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded border-b border-dashed border-cyan-400" />
            <span>Post-Credits Hook</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-rose-500" />
            <span>MCU Thread</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-slate-500" />
            <span>Direct Sequel</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded border-b border-dashed border-teal-400" />
            <span>Cameo / Nod</span>
          </div>
        </div>
      )}
    </div>
  );
}
