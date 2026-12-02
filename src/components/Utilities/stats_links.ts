// Everywhere Matt is online, shown in this order in the Stats overlay.
//
// To add a link, copy a line below and change it. This is the only file to
// edit: llms.txt and the About page's structured data are built from it.
//
// kind:
//   'profile' - a page that is about Matt (GitHub, LinkedIn). Search engines
//               are told it's the same person (the Person schema's sameAs),
//               and llms.txt lists it under "Profiles".
//   'mention' - a page or document that mentions Matt (news, minutes, award
//               lists). Shown here, and llms.txt lists it under "Mentions".
export type StatsLink = { label: string; href: string; kind: 'profile' | 'mention' };

export const STATS_LINKS: StatsLink[] = [
  { kind: 'profile', label: 'GitHub', href: 'https://github.com/pelnik' },
  { kind: 'profile', label: 'LinkedIn', href: 'https://www.linkedin.com/in/mpelnik/' },
  { kind: 'mention', label: 'TCC', href: 'https://www.tulsacc.edu/documents/tcc-board-regents-meeting-minutes-june-18-2026' },
  { kind: 'mention', label: 'Jimmie Dean Scholarship', href: 'https://app.jimmiedeanfoundation.org/apply/recipients_new.php' },
  { kind: 'mention', label: 'Academic Scholar', href: 'https://digitalprairie.ok.gov/digital/api/collection/stgovpub/id/83070/download' },
  { kind: 'mention', label: 'Graduation', href: 'https://www.yumpu.com/en/document/read/30323222/rrowpoint-broken-arrow-public-schools' },
  { kind: 'mention', label: 'Latin Test', href: 'https://tulsaworld.com/archive/article_cfb3a089-0f25-5436-81be-8531018ba276.html' },
];

export function archiveUrl(href: string): string {
  return `https://web.archive.org/web/${href}`;
}

// The link sections of llms.txt, generated at build time (see vite.config.mts).
export function llmsLinkSections(links: StatsLink[] = STATS_LINKS): string {
  const sections: [string, StatsLink['kind']][] = [
    ['Profiles', 'profile'],
    ['Mentions', 'mention'],
  ];
  return sections
    .map(([heading, kind]) => {
      const items = links.filter((link) => link.kind === kind);
      if (items.length === 0) return '';
      return `## ${heading}\n\n${items.map(({ label, href }) => `- [${label}](${href})`).join('\n')}\n`;
    })
    .filter(Boolean)
    .join('\n');
}
