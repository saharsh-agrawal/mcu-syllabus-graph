import type { LaneDefinition, LaneId } from '../types/mcu';

export const LANES: LaneDefinition[] = [
  {
    id: 'pre-mcu-legacy',
    label: 'Pre-MCU Legacy',
    shortLabel: 'Blade / FF / DD',
    studio: 'New Line & Fox (1998–2007)',
    description: 'Blade trilogy, 2003 Daredevil/Elektra & 2005–07 Fantastic Four',
    columnIndex: 0,
    accentColor: '#38bdf8',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    borderClass: 'border-sky-500/40',
  },
  {
    id: 'fox-xmen',
    label: 'Fox X-Men & Deadpool',
    shortLabel: 'X-Men / DP',
    studio: '20th Century Fox',
    description: 'Earth-10005 X-Men, Logan, Deadpool & unlinked New Mutants',
    columnIndex: 1,
    accentColor: '#facc15',
    badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
    borderClass: 'border-amber-400/40',
  },
  {
    id: 'mcu',
    label: 'Mainline MCU',
    shortLabel: 'MCU Core',
    studio: 'Marvel Studios',
    description: 'Earth-616 core films, Disney+ series & Phase 4–6 Multiverse hubs',
    columnIndex: 2,
    accentColor: '#f43f5e',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    borderClass: 'border-rose-500/50',
  },
  {
    id: 'marvel-tv',
    label: 'Marvel Television',
    shortLabel: 'ABC / Netflix',
    studio: 'ABC & Netflix',
    description: 'Agent Carter, Defenders Saga & Inhumans integrated into MCU',
    columnIndex: 3,
    accentColor: '#a855f7',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    borderClass: 'border-purple-500/40',
  },
  {
    id: 'sony',
    label: 'Sony Marvel',
    shortLabel: 'Sony Spider-Man',
    studio: 'Sony Pictures',
    description: 'Raimi, Webb, Venom/SSU, Spider-Verse & unlinked spin-offs',
    columnIndex: 4,
    accentColor: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    borderClass: 'border-emerald-500/40',
  },
];

export const LANE_BY_ID: Record<LaneId, LaneDefinition> = Object.fromEntries(
  LANES.map((lane) => [lane.id, lane]),
) as Record<LaneId, LaneDefinition>;
