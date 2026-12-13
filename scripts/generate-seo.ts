import fs from 'node:fs';
import path from 'node:path';
import { EDGES } from '../src/data/edges';
import { LANE_BY_ID, LANES } from '../src/data/lanes';
import { TITLES, TITLE_BY_ID } from '../src/data/titles';
import {
  formatRuntime,
  getBubbleAsOf,
  getDirectDependents,
  getPrerequisites,
} from '../src/lib/graph';
import type { TitleNode } from '../src/types/mcu';

const SITE_URL = 'https://mcu-syllabus-graph.vercel.app';
const FLAGSHIP_IDS = new Set([
  'avengers-doomsday-2026',
  'visionquest-s1-2026',
  'spider-man-brand-new-day-2026',
  'daredevil-born-again-s2-2026',
  'wonder-man-s1-2026',
  'marvel-zombies-2025',
  'fantastic-four-first-steps-2025',
  'ironheart-s1-2025',
  'thunderbolts-2025',
  'daredevil-born-again-s1-2025',
  'cap-brave-new-world-2025',
  'agatha-all-along-s1-2024',
  'deadpool-wolverine-2024',
  'the-marvels-2023',
  'doctor-strange-mom-2022',
  'wakanda-forever-2022',
  'spider-man-nwh-2021',
  'eternals-2021',
  'shang-chi-2021',
]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function replaceTagContent(
  html: string,
  pattern: RegExp,
  replacement: string,
): string {
  return pattern.test(html) ? html.replace(pattern, replacement) : html;
}

function buildHeadTags({
  title,
  description,
  canonicalUrl,
  jsonLdBlocks,
}: {
  title: string;
  description: string;
  canonicalUrl: string;
  jsonLdBlocks: unknown[];
}): {
  applyToHtml: (baseHtml: string) => string;
} {
  return {
    applyToHtml(baseHtml: string): string {
      let out = baseHtml;
      const safeTitle = escapeHtml(title);
      const safeDesc = escapeHtml(description);
      const safeUrl = escapeHtml(canonicalUrl);

      out = replaceTagContent(out, /<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`);
      out = replaceTagContent(
        out,
        /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
        `<meta name="description" content="${safeDesc}" />`,
      );
      out = replaceTagContent(
        out,
        /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/,
        `<link rel="canonical" href="${safeUrl}" />`,
      );
      out = replaceTagContent(
        out,
        /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/,
        `<meta property="og:url" content="${safeUrl}" />`,
      );
      out = replaceTagContent(
        out,
        /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/,
        `<meta property="og:title" content="${safeTitle}" />`,
      );
      out = replaceTagContent(
        out,
        /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
        `<meta property="og:description" content="${safeDesc}" />`,
      );
      out = replaceTagContent(
        out,
        /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/,
        `<meta name="twitter:title" content="${safeTitle}" />`,
      );
      out = replaceTagContent(
        out,
        /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
        `<meta name="twitter:description" content="${safeDesc}" />`,
      );

      const scripts = jsonLdBlocks
        .map((block) => `<script type="application/ld+json">${escapeJsonLd(block)}</script>`)
        .join('\n    ');
      out = out.replace('</head>', `    ${scripts}\n  </head>`);
      return out;
    },
  };
}

function injectRootContent(html: string, innerHtml: string): string {
  return html.replace(
    '<div id="root"></div>',
    `<div id="root">${innerHtml}</div>`,
  );
}

function renderTitleSyllabusPage(baseHtml: string, target: TitleNode): string {
  const core = getPrerequisites(target.id, TITLES, EDGES, { scope: 'core' })!;
  const balanced = getPrerequisites(target.id, TITLES, EDGES, { scope: 'balanced' })!;
  const full = getPrerequisites(target.id, TITLES, EDGES, { scope: 'full' })!;
  const dependents = getDirectDependents(target.id, TITLES, EDGES);
  const lane = LANE_BY_ID[target.lane];

  const hasPrereqs = full.totalTitles > 0;
  const pageTitle = hasPrereqs
    ? `What to Watch Before ${target.title} (${target.releaseYear}) — MCU Syllabus Graph`
    : `${target.title} (${target.releaseYear}) — MCU Connection & Watch Guide`;

  const description = hasPrereqs
    ? `Watch syllabus for ${target.title} (${target.releaseYear}): ${core.totalTitles} core essential titles (${formatRuntime(core.knownRuntimeMinutes)}), ${balanced.totalTitles} recommended with bridges (${formatRuntime(balanced.knownRuntimeMinutes)}), or ${full.totalTitles} total recursive prequels (${formatRuntime(full.knownRuntimeMinutes)}).`
    : `${target.title} (${target.releaseYear}, ${target.universeLabel}): ${target.tagline} See which newer MCU movies pull from this title.`;

  const canonicalUrl = `${SITE_URL}/syllabus/${target.id}`;

  const externalCount = full.allAncestors.filter((a) => !a.node.originallyMcu).length;

  const faqEntities = [
    {
      '@type': 'Question',
      name: `What do I need to watch before ${target.title} (${target.releaseYear})?`,
      acceptedAnswer: {
        '@type': 'Answer',
        text: hasPrereqs
          ? `For ${target.title}, the core plot-essential syllabus is ${core.totalTitles} prior titles (${formatRuntime(core.knownRuntimeMinutes)}): ${core.allAncestors.map((a) => `${a.node.title} (${a.node.releaseYear})`).join(', ') || 'none'}. Expanding to recommended multiverse bridges covers ${balanced.totalTitles} titles (${formatRuntime(balanced.knownRuntimeMinutes)}), and the complete recursive tree reaches ${full.totalTitles} titles (${formatRuntime(full.knownRuntimeMinutes)}).`
          : `${target.title} (${target.releaseYear}) has no prior prerequisites in this curated MCU bridge dataset and serves as an entry point.`,
      },
    },
    {
      '@type': 'Question',
      name: `How long does it take to watch everything connected to ${target.title}?`,
      acceptedAnswer: {
        '@type': 'Answer',
        text: hasPrereqs
          ? `Core essentials take ${formatRuntime(core.knownRuntimeMinutes)}, Recommended with cross-universe bridges takes ${formatRuntime(balanced.knownRuntimeMinutes)}, and the full recursive syllabus totals ${formatRuntime(full.knownRuntimeMinutes)}.`
          : `${target.title} itself has a runtime of ${formatRuntime(target.runtimeMinutes)}.`,
      },
    },
    {
      '@type': 'Question',
      name: `Are non-MCU movies required before ${target.title}?`,
      acceptedAnswer: {
        '@type': 'Answer',
        text:
          externalCount > 0
            ? `Yes—${externalCount} legacy or external-studio titles (across Fox, Sony, New Line, or Marvel Television) are recursively connected to ${target.title}.`
            : dependents.length > 0
              ? `${target.title} is an external or early title that later projects pull from: ${dependents.map((d) => `${d.node.title} (${d.node.releaseYear})`).join(', ')}.`
              : `${target.title} relies only on mainline Marvel Studios titles in this dataset.`,
      },
    },
  ];

  const jsonLdBlocks: unknown[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MCU Syllabus Graph', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: target.title, item: canonicalUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqEntities,
    },
  ];

  if (full.allAncestors.length > 0) {
    jsonLdBlocks.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Watch Syllabus for ${target.title} (${target.releaseYear})`,
      numberOfItems: full.allAncestors.length,
      itemListElement: full.allAncestors.map((a, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${a.node.title} (${a.node.releaseYear})`,
        url: `${SITE_URL}/syllabus/${a.node.id}`,
      })),
    });
  }

  const headApplied = buildHeadTags({
    title: pageTitle,
    description,
    canonicalUrl,
    jsonLdBlocks,
  }).applyToHtml(baseHtml);

  const coreListHtml = core.allAncestors
    .map(
      (a) =>
        `<li><a href="/syllabus/${a.node.id}">${escapeHtml(a.node.title)} (${a.node.releaseYear})</a> — ${escapeHtml(formatRuntime(a.node.runtimeMinutes))}</li>`,
    )
    .join('');

  const fullListHtml = full.allAncestors
    .map(
      (a) =>
        `<li><a href="/syllabus/${a.node.id}">${escapeHtml(a.node.title)} (${a.node.releaseYear})</a> · ${escapeHtml(a.effectiveStrength)} (${Math.round(a.relevanceScore * 100)}%) — ${escapeHtml(a.viaEdges[0]?.bridgeDetails.summary ?? a.node.tagline)}</li>`,
    )
    .join('');

  const dependentsHtml = dependents
    .map(
      (d) =>
        `<li><a href="/syllabus/${d.node.id}">${escapeHtml(d.node.title)} (${d.node.releaseYear})</a> — ${escapeHtml(d.edge.bridgeDetails.summary)}</li>`,
    )
    .join('');

  const bodyHtml = `
    <main class="mx-auto max-w-4xl px-6 py-10 text-slate-100">
      <nav aria-label="Breadcrumb" class="text-xs text-slate-400">
        <a href="/">MCU Syllabus Graph</a> / <a href="/bubble">Bubble Timeline</a> / <span>${escapeHtml(target.title)}</span>
      </nav>
      <header class="mt-4">
        <p class="text-xs font-semibold uppercase tracking-wider text-rose-400">${escapeHtml(lane.label)} · ${escapeHtml(target.universeLabel)} · ${escapeHtml(target.releaseDate)}</p>
        <h1 class="mt-1 text-3xl font-bold">What to Watch Before ${escapeHtml(target.title)} (${target.releaseYear})</h1>
        <p class="mt-2 text-sm text-slate-300">${escapeHtml(target.tagline)} Runtime: ${escapeHtml(formatRuntime(target.runtimeMinutes))}.</p>
      </header>
      <section class="mt-6 grid gap-3 sm:grid-cols-3">
        <div><h2>Core Essential</h2><p>${core.totalTitles} titles · ${escapeHtml(formatRuntime(core.knownRuntimeMinutes))}</p></div>
        <div><h2>Recommended + Bridges</h2><p>${balanced.totalTitles} titles · ${escapeHtml(formatRuntime(balanced.knownRuntimeMinutes))}</p></div>
        <div><h2>Full Recursive Tree</h2><p>${full.totalTitles} titles · ${escapeHtml(formatRuntime(full.knownRuntimeMinutes))}</p></div>
      </section>
      ${
        core.totalTitles > 0
          ? `<section class="mt-6"><h2>Core Essential Watch Order</h2><ol>${coreListHtml}</ol></section>`
          : ''
      }
      ${
        full.totalTitles > 0
          ? `<section class="mt-6"><h2>Full Recursive Syllabus (${full.totalTitles} Titles)</h2><ol>${fullListHtml}</ol></section>`
          : '<section class="mt-6"><p>No prior prerequisites in this curated bridge graph—a standalone entry point.</p></section>'
      }
      ${
        dependents.length > 0
          ? `<section class="mt-6"><h2>Pulled Into Later Releases</h2><ul>${dependentsHtml}</ul></section>`
          : ''
      }
    </main>
  `;

  return injectRootContent(headApplied, bodyHtml);
}

function renderHomePage(baseHtml: string): string {
  const canonicalUrl = `${SITE_URL}/`;
  const flagshipTitles = TITLES.filter((t) => FLAGSHIP_IDS.has(t.id));

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'What is MCU Syllabus Graph?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'MCU Syllabus Graph is an interactive directed dependency graph and watch-order calculator showing how Marvel Studios expands both forward and backward—pulling legacy Blade, Fox X-Men, Sony Spider-Man, and Netflix Daredevil titles into modern MCU watchlists.',
        },
      },
      {
        '@type': 'Question',
        name: 'What do I need to watch before Avengers: Doomsday (2026)?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: (() => {
            const core = getPrerequisites('avengers-doomsday-2026', TITLES, EDGES, { scope: 'core' })!;
            const full = getPrerequisites('avengers-doomsday-2026', TITLES, EDGES, { scope: 'full' })!;
            return `Core essentials require ${core.totalTitles} titles (${formatRuntime(core.knownRuntimeMinutes)}), while the full recursive tree spans ${full.totalTitles} titles (${formatRuntime(full.knownRuntimeMinutes)}) across Marvel Studios, Fox X-Men, Blade, Sony Spider-Man, and Netflix Daredevil.`;
          })(),
        },
      },
      {
        '@type': 'Question',
        name: 'Why are Blade (1998), X-Men, and Raimi Spider-Man connected to the MCU?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Multiverse crossover films like Spider-Man: No Way Home (2021), Doctor Strange in the Multiverse of Madness (2022), The Marvels (2023), and Deadpool & Wolverine (2024) brought back original actors from Fox, New Line, and Sony franchises, creating directed continuity bridges back to 1998.',
        },
      },
      {
        '@type': 'Question',
        name: 'Why are Venom and Morbius connected to the MCU while Madame Web and Kraven are not?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'MCU connections behave as a directed bridge graph, not blanket studio inheritance. Venom: Let There Be Carnage and Morbius share direct multiverse post-credits bridges with Spider-Man: No Way Home, whereas standalone Sony spin-offs Madame Web (2024) and Kraven the Hunter (2024) have no MCU bridge edges.',
        },
      },
    ],
  };

  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'MCU Syllabus Graph',
    url: canonicalUrl,
    applicationCategory: 'EntertainmentApplication',
    operatingSystem: 'Any',
    description:
      'Interactive MCU watch order calculator and directed multiverse dependency graph tracking 1998–2026 Marvel films and series.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  const headApplied = buildHeadTags({
    title: 'MCU Syllabus Graph — Interactive Marvel Watch Order & Multiverse Bridge Map',
    description:
      'Pick any Marvel movie or series to see its core, recommended, or full recursive watch syllabus and interactive graph showing how the MCU pulled in Blade, Fox X-Men, Sony Spider-Man, and Daredevil.',
    canonicalUrl,
    jsonLdBlocks: [webAppSchema, faqSchema],
  }).applyToHtml(baseHtml);

  const guidesHtml = flagshipTitles
    .map((t) => {
      const bal = getPrerequisites(t.id, TITLES, EDGES, { scope: 'balanced' })!;
      const full = getPrerequisites(t.id, TITLES, EDGES, { scope: 'full' })!;
      return `<li><a href="/syllabus/${t.id}">${escapeHtml(t.title)} (${t.releaseYear})</a> — ${bal.totalTitles} recommended (${escapeHtml(formatRuntime(bal.knownRuntimeMinutes))}) / ${full.totalTitles} full (${escapeHtml(formatRuntime(full.knownRuntimeMinutes))})</li>`;
    })
    .join('');

  const allCatalogHtml = TITLES.map(
    (t) =>
      `<li><a href="/syllabus/${t.id}">${escapeHtml(t.title)} (${t.releaseYear})</a> · ${escapeHtml(t.universeLabel)}</li>`,
  ).join('');

  const bodyHtml = `
    <main class="mx-auto max-w-4xl px-6 py-10 text-slate-100">
      <header>
        <h1>MCU Syllabus Graph — Bidirectional Marvel Watch Order &amp; Bridge Map (1998–2026)</h1>
        <p>Unlike linear franchises that only add sequels forward, the MCU expands both forward and backward by pulling legacy Blade, Fox X-Men, Sony Spider-Man, and Netflix Daredevil titles into modern films.</p>
        <p><a href="/bubble">Explore the 2008–2026 MCU Bubble Timeline</a></p>
      </header>
      <section class="mt-6">
        <h2>Popular Watch Syllabi</h2>
        <ul>${guidesHtml}</ul>
      </section>
      <section class="mt-6">
        <h2>Curated ${TITLES.length}-Title Bridge Catalog</h2>
        <ul>${allCatalogHtml}</ul>
      </section>
    </main>
  `;

  return injectRootContent(headApplied, bodyHtml);
}

function renderBubblePage(baseHtml: string): string {
  const canonicalUrl = `${SITE_URL}/bubble`;
  const milestones = [2008, 2018, 2019, 2021, 2024, 2026].map((year) =>
    getBubbleAsOf(year, TITLES, EDGES),
  );

  const jsonLdBlocks: unknown[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MCU Syllabus Graph', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Bubble Timeline', item: canonicalUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'When did older Marvel movies enter the MCU bubble?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'In 2019 Endgame pulled in Agent Carter via Edwin Jarvis. In 2021 Hawkeye and Spider-Man: No Way Home pulled in Netflix Daredevil, Raimi Spider-Man (2002), Webb Spider-Man (2012), and Venom. In 2024 Deadpool & Wolverine reached all the way back to Blade (1998), Fox X-Men (2000), Daredevil (2003), Elektra (2005), and Fantastic Four (2005).',
          },
        },
      ],
    },
  ];

  const headApplied = buildHeadTags({
    title: 'MCU Bubble Timeline (2008–2026) — How Legacy Marvel Movies Joined the MCU',
    description:
      'Scrub from 2008 Iron Man to 2026 Avengers: Doomsday to see the exact year Blade (1998), Fox X-Men, Tobey & Andrew Spider-Man, Venom, and Netflix Daredevil entered the MCU bubble.',
    canonicalUrl,
    jsonLdBlocks,
  }).applyToHtml(baseHtml);

  const milestoneHtml = milestones
    .map(
      (m) =>
        `<li><strong>${m.asOfYear}</strong>: Oldest reach ${m.earliestExternalYear ?? 2008} · ${m.externalPulledCount} external titles pulled in · Total syllabus ${escapeHtml(formatRuntime(m.totalMinutesInSyllabus))}</li>`,
    )
    .join('');

  const bodyHtml = `
    <main class="mx-auto max-w-4xl px-6 py-10 text-slate-100">
      <nav aria-label="Breadcrumb"><a href="/">MCU Syllabus Graph</a> / <span>Bubble Timeline</span></nav>
      <h1>MCU Bubble Timeline (2008–2026)</h1>
      <p>The MCU bubble expands through directed crossover bridges—pulling older prequels in backward without automatically absorbing unrelated spin-offs like Madame Web, Kraven the Hunter, or The New Mutants.</p>
      <ul>${milestoneHtml}</ul>
    </main>
  `;

  return injectRootContent(headApplied, bodyHtml);
}

function generateLlmsFiles(distDir: string): void {
  const b2026 = getBubbleAsOf(2026, TITLES, EDGES);
  const flagshipLines = TITLES.filter((t) => FLAGSHIP_IDS.has(t.id))
    .map((t) => {
      const core = getPrerequisites(t.id, TITLES, EDGES, { scope: 'core' })!;
      const bal = getPrerequisites(t.id, TITLES, EDGES, { scope: 'balanced' })!;
      const full = getPrerequisites(t.id, TITLES, EDGES, { scope: 'full' })!;
      return `- [${t.title} (${t.releaseYear})](${SITE_URL}/syllabus/${t.id}): Core ${core.totalTitles} (${formatRuntime(core.knownRuntimeMinutes)}), Recommended ${bal.totalTitles} (${formatRuntime(bal.knownRuntimeMinutes)}), Full Recursive ${full.totalTitles} (${formatRuntime(full.knownRuntimeMinutes)})`;
    })
    .join('\n');

  const llmsTxt = `# MCU Syllabus Graph

> Interactive directed dependency graph and watch-order calculator showing how the Marvel Cinematic Universe expands both forward and backward (1998–2026), pulling legacy Blade, Fox X-Men, Sony Spider-Man, and Netflix Daredevil titles into modern MCU watchlists.

## Key Pages
- [Interactive Explorer](${SITE_URL}/): Focused prerequisite trees with Core, Recommended (relevance-decayed), and Full Recursive modes.
- [MCU Bubble Timeline (2008–2026)](${SITE_URL}/bubble): Year-by-year expansion showing when external franchises entered the MCU (${b2026.externalPulledCount} external titles pulled back to ${b2026.earliestExternalYear}; standalone spin-offs Madame Web, Kraven, and The New Mutants remain outside).
- [Full Machine-Readable Graph & Bridges](${SITE_URL}/llms-full.txt): Complete ${TITLES.length}-title catalog, direct dependency edges, and character bridge explanations.

## Flagship Watch Syllabi
${flagshipLines}
`;

  const laneSection = LANES.map(
    (l) => `- **${l.label}** (\`${l.id}\`): ${l.description}`,
  ).join('\n');

  const titlesSection = TITLES.map(
    (t) =>
      `- \`${t.id}\`: **${t.title}** (${t.releaseDate}) · ${t.type} · ${formatRuntime(t.runtimeMinutes)} · ${t.universeLabel} · originallyMCU=${t.originallyMcu} — ${t.tagline}`,
  ).join('\n');

  const bridgesSection = EDGES.filter((e) => {
    const f = TITLE_BY_ID[e.from];
    const to = TITLE_BY_ID[e.to];
    return f && to && (f.lane !== to.lane || e.linkType === 'post_credits');
  })
    .map((e) => {
      const f = TITLE_BY_ID[e.from]!;
      const to = TITLE_BY_ID[e.to]!;
      return `- **${f.title} (${f.releaseYear}) → ${to.title} (${to.releaseYear})** [${e.linkType}, ${e.strength}]: ${e.bridgeDetails.summary} (Characters: ${e.bridgeDetails.characters.join(', ')})`;
    })
    .join('\n');

  const llmsFullTxt = `# MCU Syllabus Graph — Complete Knowledge Base

Canonical URL: ${SITE_URL}
Dataset Scope: ${TITLES.length} curated bridge titles (1998–2026), ${EDGES.length} directed prerequisite/bridge edges.

## Relevance Decay Definition
MCU Syllabus Graph computes backward reachability with path attenuation:
- \`core\` (score >= 0.50): Plot-essential backbone only.
- \`balanced\` (score >= 0.30): Default truncated syllabus keeping direct multiverse bridges while attenuating distant 5+ hop setups.
- \`full\` (score > 0): Complete recursive transitive closure.

## Continuity Lanes
${laneSection}

## Flagship Syllabus Breakdown
${flagshipLines}

## Cross-Universe & Post-Credits Bridges
${bridgesSection}

## All ${TITLES.length} Curated Titles
${titlesSection}
`;

  fs.writeFileSync(path.join(distDir, 'llms.txt'), llmsTxt, 'utf8');
  fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFullTxt, 'utf8');
}

export async function generateSeoArtifacts(rootDir: string): Promise<void> {
  const distDir = path.join(rootDir, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndexPath)) {
    throw new Error(`Expected built index.html at ${distIndexPath}`);
  }

  const baseHtml = fs.readFileSync(distIndexPath, 'utf8');
  const today = new Date().toISOString().slice(0, 10);

  // 1. Enhance dist/index.html
  fs.writeFileSync(distIndexPath, renderHomePage(baseHtml), 'utf8');

  // 2. Generate dist/bubble/index.html
  const bubbleDir = path.join(distDir, 'bubble');
  fs.mkdirSync(bubbleDir, { recursive: true });
  fs.writeFileSync(path.join(bubbleDir, 'index.html'), renderBubblePage(baseHtml), 'utf8');

  // 3. Generate static landing pages for every title: dist/syllabus/<id>/index.html
  const syllabusRoot = path.join(distDir, 'syllabus');
  fs.mkdirSync(syllabusRoot, { recursive: true });
  for (const title of TITLES) {
    const dir = path.join(syllabusRoot, title.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      renderTitleSyllabusPage(baseHtml, title),
      'utf8',
    );
  }

  // 4. Generate dist/sitemap.xml
  const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
    { loc: `${SITE_URL}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${SITE_URL}/bubble`, priority: '0.9', changefreq: 'weekly' },
    ...TITLES.map((t) => ({
      loc: `${SITE_URL}/syllabus/${t.id}`,
      priority: FLAGSHIP_IDS.has(t.id) ? '0.9' : '0.7',
      changefreq: t.releaseYear >= 2025 ? 'weekly' : 'monthly',
    })),
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

  // 5. Generate dist/llms.txt and dist/llms-full.txt
  generateLlmsFiles(distDir);

  console.log(
    `[SEO/GEO] Generated home, /bubble, ${TITLES.length} /syllabus/* pages, sitemap.xml (${urls.length} URLs), llms.txt, and llms-full.txt.`,
  );
}
