import { ArrowLeft, ArrowRight, Clock, GitBranch, Layers, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    icon: GitBranch,
    accent: 'from-rose-500 to-amber-500',
    badge: '1 / 3 · Bidirectional Syllabus',
    title: 'One MCU Movie Pulls Decades Behind It',
    body: 'Most franchises only grow forward. The MCU grows backward too—pulling older non-MCU films (like 1998 Blade, Fox X-Men, Tobey/Andrew Spider-Man, and Netflix Daredevil) into its watch syllabus.',
    tip: 'Start with the Focused Syllabus Tree (already loaded for Avengers: Doomsday), or pick any movie from the top bar.',
  },
  {
    icon: Layers,
    accent: 'from-amber-400 to-sky-400',
    badge: '2 / 3 · Truncated vs. Full Tree',
    title: 'Control How Deep the Syllabus Goes',
    body: 'Chaining every indirect prequel quickly balloons to 60+ titles. Use Core for must-watch plot links, Recommended (default) for smart relevance-trimmed bridges, or Full Recursive for every ancestor.',
    tip: 'Tap any card or connection line to inspect why it’s connected—your current tree stays intact until you click "Explore Its Syllabus".',
  },
  {
    icon: Clock,
    accent: 'from-purple-400 to-emerald-400',
    badge: '3 / 3 · MCU Bubble Timeline',
    title: 'Watch the Bubble Grow from 2008 to 2026',
    body: 'Switch to Bubble Timeline at the top to scrub through release years. Notice that the bubble is directed—Venom links into the MCU, while standalone spin-offs like Madame Web & Kraven remain outside.',
    tip: 'You can reopen this guide anytime using the ? button in the top bar.',
  },
];

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = STEPS[stepIndex];
  const Icon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Guide"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl">
        <div className={`h-1.5 w-full bg-gradient-to-r ${step.accent}`} />

        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${step.accent} text-slate-950 shadow`}
              >
                <Icon className="h-4.5 w-4.5 stroke-[2.4]" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {step.badge}
                </div>
                <h2 className="text-base font-bold text-white">{step.title}</h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Skip tutorial"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3.5 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
            {step.body}
          </p>

          <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="leading-relaxed">{step.tip}</span>
          </div>

          {/* Progress dots */}
          <div className="mt-5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to step ${idx + 1}`}
                  onClick={() => setStepIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIndex ? 'w-6 bg-rose-500' : 'w-2 bg-slate-700 hover:bg-slate-600'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {isFirst ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white"
                >
                  Skip
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-400"
                >
                  Start Exploring
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
                  className="flex items-center gap-1 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-400"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
