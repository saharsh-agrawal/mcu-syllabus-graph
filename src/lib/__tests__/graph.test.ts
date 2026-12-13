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

  it('recursively pulls Blade (1998), X-Men, Elektra, and FF into Deadpool & Wolverine', () => {
    const report = getPrerequisites('deadpool-wolverine-2024', TITLES, EDGES);
    expect(report).not.toBeNull();
    const ids = new Set(report!.allAncestors.map((a) => a.node.id));

    expect(ids.has('blade-trinity-2004')).toBe(true);
    expect(ids.has('blade-1998')).toBe(true); // indirect recursive ancestor!
    expect(ids.has('daredevil-2003')).toBe(true); // indirect via Elektra!
    expect(ids.has('ff-2005')).toBe(true); // indirect via FF Silver Surfer!
    expect(ids.has('xmen-2000')).toBe(true); // indirect via DOFP/Logan!
    expect(ids.has('loki-s1-2021')).toBe(true);
    expect(ids.has('endgame-2019')).toBe(true);
    expect(ids.has('new-mutants-2020')).toBe(false);

    const focusedLayout = computeFocusedLayout(
      TITLES,
      EDGES,
      report!.subgraphNodeIds,
      report!.subgraphEdgeIds,
    );
    expect(Object.keys(focusedLayout.positions).length).toBe(report!.totalTitles + 1);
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
});
