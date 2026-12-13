import { describe, expect, it } from 'vitest';
import { EDGES } from '../../data/edges';
import { TITLES } from '../../data/titles';
import { getBubbleAsOf, getDirectDependents, getPrerequisites, validateGraph } from '../graph';
import { computeFocusedLayout, computeTimelineLayout, NODE_HEIGHT, NODE_WIDTH } from '../layout';

describe('MCU Syllabus Graph Integrity & Traversal', () => {
  it('passes full dataset validation with zero cycles or chronological inversions', () => {
    const result = validateGraph(TITLES, EDGES);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('lays out all nodes with zero coordinate overlap and strictly downward edges', () => {
    const layout = computeTimelineLayout(TITLES, EDGES);

    for (const e of EDGES) {
      const fromPos = layout.positions[e.from];
      const toPos = layout.positions[e.to];
      expect(fromPos).toBeDefined();
      expect(toPos).toBeDefined();
      expect(fromPos.y).toBeLessThan(toPos.y);
    }

    // No two title bounding boxes overlap in 2D canvas space
    for (let i = 0; i < TITLES.length; i += 1) {
      const a = layout.positions[TITLES[i].id];
      for (let j = i + 1; j < TITLES.length; j += 1) {
        const b = layout.positions[TITLES[j].id];
        const xOverlap = Math.abs(a.x - b.x) < NODE_WIDTH;
        const yOverlap = Math.abs(a.y - b.y) < NODE_HEIGHT;
        expect(xOverlap && yOverlap).toBe(false);
      }
    }
  });

  it('recursively pulls Blade (1998), X-Men, Elektra, and FF into Deadpool & Wolverine and truncates by relevance', () => {
    const full = getPrerequisites('deadpool-wolverine-2024', TITLES, EDGES, { scope: 'full' });
    expect(full).not.toBeNull();
    const fullIds = new Set(full!.allAncestors.map((a) => a.node.id));

    expect(fullIds.has('blade-trinity-2004')).toBe(true);
    expect(fullIds.has('blade-1998')).toBe(true); // indirect recursive ancestor!
    expect(fullIds.has('daredevil-2003')).toBe(true); // indirect via Elektra!
    expect(fullIds.has('ff-2005')).toBe(true); // indirect via FF Silver Surfer!
    expect(fullIds.has('xmen-2000')).toBe(true); // indirect via DOFP/Logan!
    expect(fullIds.has('loki-s1-2021')).toBe(true);
    expect(fullIds.has('endgame-2019')).toBe(true);
    expect(fullIds.has('new-mutants-2020')).toBe(false);

    // Bottleneck strength: Blade 1 enters D&W via recommended Blade 3 bridge, not essential
    const blade1Entry = full!.allAncestors.find((a) => a.node.id === 'blade-1998');
    expect(blade1Entry?.effectiveStrength).toBe('recommended');

    // Balanced scope keeps multiverse bridges (Blade, X-Men, FF, Elektra) while pruning 6-hop 2008 Iron Man / Agent Carter
    const balanced = getPrerequisites('deadpool-wolverine-2024', TITLES, EDGES, {
      scope: 'balanced',
    });
    const balancedIds = new Set(balanced!.allAncestors.map((a) => a.node.id));
    expect(balancedIds.has('blade-1998')).toBe(true);
    expect(balancedIds.has('logan-2017')).toBe(true);
    expect(balancedIds.has('iron-man-2008')).toBe(false);
    expect(balancedIds.has('agent-carter-s1-2015')).toBe(false);

    // Core scope gives strictly the plot-essential core
    const core = getPrerequisites('deadpool-wolverine-2024', TITLES, EDGES, { scope: 'core' });
    const coreIds = new Set(core!.allAncestors.map((a) => a.node.id));
    expect(coreIds.has('deadpool-2-2018')).toBe(true);
    expect(coreIds.has('logan-2017')).toBe(true);
    expect(coreIds.has('loki-s1-2021')).toBe(true);
    expect(coreIds.has('blade-1998')).toBe(false);

    const focusedLayout = computeFocusedLayout(
      TITLES,
      EDGES,
      full!.subgraphNodeIds,
      full!.subgraphEdgeIds,
    );
    expect(Object.keys(focusedLayout.positions).length).toBe(full!.totalTitles + 1);
    expect(focusedLayout.activeLanes.map((l) => l.id)).toEqual([
      'pre-mcu-legacy',
      'fox-xmen',
      'mcu',
      'marvel-tv',
    ]);
  });

  it('pulls Raimi, Webb, Venom, and Netflix Daredevil into Spider-Man: No Way Home without pulling Morbius', () => {
    const report = getPrerequisites('spider-man-nwh-2021', TITLES, EDGES);
    expect(report).not.toBeNull();
    const ids = new Set(report!.allAncestors.map((a) => a.node.id));

    expect(ids.has('spider-man-2002')).toBe(true);
    expect(ids.has('amazing-spider-man-2012')).toBe(true);
    expect(ids.has('venom-2018')).toBe(true);
    expect(ids.has('daredevil-s1-2015')).toBe(true);
    // Downstream Sony bridges must NOT become prerequisites of NWH
    expect(ids.has('morbius-2022')).toBe(false);
    expect(ids.has('across-spider-verse-2023')).toBe(false);

    // But Morbius DOES appear as a downstream dependent of No Way Home
    const dependents = getDirectDependents('spider-man-nwh-2021', TITLES, EDGES);
    expect(dependents.some((d) => d.node.id === 'morbius-2022')).toBe(true);
  });

  it('models the non-one-directional Sony & Fox bubble over time', () => {
    const bubble2018 = getBubbleAsOf(2018, TITLES, EDGES);
    expect(bubble2018.syllabusNodeIds.has('spider-man-2002')).toBe(false);
    expect(bubble2018.syllabusNodeIds.has('blade-1998')).toBe(false);
    // Pre-Endgame, Agent Carter spun off from MCU but had NOT yet been pulled into MCU films
    expect(bubble2018.syllabusNodeIds.has('agent-carter-s1-2015')).toBe(false);
    expect(bubble2018.outboundOnlyNodeIds.has('agent-carter-s1-2015')).toBe(true);

    const bubble2019 = getBubbleAsOf(2019, TITLES, EDGES);
    expect(bubble2019.syllabusNodeIds.has('agent-carter-s1-2015')).toBe(true);

    const bubble2021 = getBubbleAsOf(2021, TITLES, EDGES);
    expect(bubble2021.syllabusNodeIds.has('spider-man-2002')).toBe(true);
    expect(bubble2021.syllabusNodeIds.has('venom-2018')).toBe(true);
    expect(bubble2021.syllabusNodeIds.has('daredevil-s1-2015')).toBe(true);
    expect(bubble2021.syllabusNodeIds.has('blade-1998')).toBe(false);

    const bubble2026 = getBubbleAsOf(2026, TITLES, EDGES);
    expect(bubble2026.syllabusNodeIds.has('blade-1998')).toBe(true);
    // Morbius & Across the Spider-Verse borrow from MCU without MCU depending back on them
    expect(bubble2026.syllabusNodeIds.has('morbius-2022')).toBe(false);
    expect(bubble2026.outboundOnlyNodeIds.has('morbius-2022')).toBe(true);
    expect(bubble2026.connectedNodeIds.has('morbius-2022')).toBe(true);
    // Standalone / unlinked Sony & Fox entries remain OUTSIDE the bubble
    expect(bubble2026.connectedNodeIds.has('madame-web-2024')).toBe(false);
    expect(bubble2026.connectedNodeIds.has('kraven-2024')).toBe(false);
    expect(bubble2026.connectedNodeIds.has('new-mutants-2020')).toBe(false);
  });

  it('connects newly added Phase 1-6 and legacy bridges accurately', () => {
    const visionQuest = getPrerequisites('visionquest-s1-2026', TITLES, EDGES, { scope: 'full' })!;
    const vqIds = new Set(visionQuest.allAncestors.map((a) => a.node.id));
    expect(vqIds.has('age-of-ultron-2015')).toBe(true);
    expect(vqIds.has('wandavision-s1-2021')).toBe(true);
    expect(vqIds.has('agatha-all-along-s1-2024')).toBe(true);
    expect(vqIds.has('agent-carter-s1-2015')).toBe(true);

    const wonderMan = getPrerequisites('wonder-man-s1-2026', TITLES, EDGES, { scope: 'balanced' })!;
    const wmIds = new Set(wonderMan.allAncestors.map((a) => a.node.id));
    expect(wmIds.has('shang-chi-2021')).toBe(true);
    expect(wmIds.has('iron-man-3-2013')).toBe(true);

    const bnw = getPrerequisites('cap-brave-new-world-2025', TITLES, EDGES, { scope: 'core' })!;
    expect(bnw.allAncestors.some((a) => a.node.id === 'eternals-2021')).toBe(true);
    expect(bnw.allAncestors.some((a) => a.node.id === 'incredible-hulk-2008')).toBe(true);

    const bornAgainS2 = getPrerequisites('daredevil-born-again-s2-2026', TITLES, EDGES, {
      scope: 'full',
    })!;
    expect(bornAgainS2.allAncestors.some((a) => a.node.id === 'luke-cage-s1-2016')).toBe(true);
    expect(bornAgainS2.allAncestors.some((a) => a.node.id === 'iron-fist-s1-2017')).toBe(true);

    const venom3 = getPrerequisites('venom-last-dance-2024', TITLES, EDGES, { scope: 'balanced' })!;
    expect(venom3.allAncestors.some((a) => a.node.id === 'spider-man-nwh-2021')).toBe(true);
  });
});
