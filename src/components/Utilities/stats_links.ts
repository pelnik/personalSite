export type StatsLink = { label: string; href: string };

// Everywhere Matt is online, shown in this order in the Stats overlay.
// Also listed in public/llms.txt under "Profiles": update both.
export const STATS_LINKS: StatsLink[] = [
  { label: 'GitHub', href: 'https://github.com/pelnik' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/mpelnik/' },
  { label: 'TCC', href: 'https://www.tulsacc.edu/documents/tcc-board-regents-meeting-minutes-june-18-2026' },
  { label: 'Jimmie Dean Scholarship', href: 'https://app.jimmiedeanfoundation.org/apply/recipients_new.php' },
  { label: 'Academic Scholar', href: 'https://digitalprairie.ok.gov/digital/api/collection/stgovpub/id/83070/download' },
];

export function archiveUrl(href: string): string {
  return `https://web.archive.org/web/${href}`;
}
