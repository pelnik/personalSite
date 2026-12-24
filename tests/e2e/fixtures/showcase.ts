import type { Showcase } from '../../../src/components/Deals/dealsApi';

// Made-up results for /deal-finder, with every chart filled in.
const weeks = ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12'];
const picks = (week: string, index: number) => [
  { week, pickedAs: 'random' as const, up: [2, 1, 3, 2, 2, 1][index], votes: 14 },
  { week, pickedAs: 'top' as const, up: [21, 26, 5, 34, 40, 45][index], votes: index === 2 ? 9 : 70 },
];
const lot = (title: string, fields: Partial<Showcase['recent'][number]>) => ({
  title, category: 'Tools', priceType: 'bid' as const, priceCents: 9000, valueCents: 40000, score: 0.8, vote: 'up' as const, ...fields,
});

export const showcase: Showcase = {
  votes: 512,
  takeover: null,
  recent: [
    lot('Workbench with vise', {}),
    lot('Conference table, seats 12, with a title long enough to wrap', { category: 'Furniture', score: 0.7, vote: 'down' }),
    lot('Drill press', { priceCents: 11050, valueCents: null, score: 0.2 }),
    lot('Garden bench', { category: 'Home', priceType: 'fixed', priceCents: 5000, valueCents: 11000, score: 0.4, vote: 'down' }),
    lot('Pallet jack', { category: null, score: null }),
    lot('Whiteboards, lot of 8', { category: 'Home', priceCents: null, score: 0.1, vote: 'down' }),
  ],
  funnel: { collected: 24180, opened: 1935, shown: 540, liked: 171 },
  learning: { weeks, votes: weeks.flatMap(picks) },
  likes: [
    { name: 'Tools', up: 96, down: 88 }, { name: 'Furniture', up: 41, down: 137 },
    { name: 'Home', up: 31, down: 102 }, { name: 'Other', up: 3, down: 14 },
  ],
  accuracy: weeks.map((day, index) => ({ day, claude: 0.62 + index / 200, model: 0.52 + index / 30 })),
};
