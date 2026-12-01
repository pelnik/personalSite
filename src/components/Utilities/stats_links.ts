export type StatsLink = { label: string; href: string };

// Everywhere Matt is online, shown in this order in the Stats overlay.
// Also listed in public/llms.txt under "Profiles": update both.
export const STATS_LINKS: StatsLink[] = [
  { label: 'GitHub', href: 'https://github.com/pelnik' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/mpelnik/' },
];

export function archiveUrl(href: string): string {
  return `https://web.archive.org/web/${href}`;
}
