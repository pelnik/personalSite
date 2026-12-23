export type Series = { key: string; label: string; color: string };
export type Point = { bucket: string; values: Record<string, number> };

export const VOTES: Series[] = [
  { key: 'up', label: 'Up', color: '#257de0' },
  { key: 'down', label: 'Down', color: '#f47230' },
];

// Checked for color blindness in this order, so neighbors in a stack stay apart.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];
const REST = { key: 'rest', label: 'Everything else', color: '#8a949c' };
const UNSORTED = { key: 'Unsorted', label: 'Unsorted', color: '#c5ccd2' };

// Groups counts into one stack per bucket. A name's color comes from its place
// in `order`, so it stays the same whatever the date range. More colors than
// this can't be told apart, so names further down share one.
export function stack(buckets: string[], rows: { bucket: string; name: string; count: number }[], order: string[]) {
  const all: Series[] = [...order.slice(0, COLORS.length).map((name, index) => ({ key: name, label: name, color: COLORS[index] })), REST, UNSORTED];
  const keyOf = (name: string) => all.find(({ key }) => key === name)?.key ?? REST.key;
  const points = new Map<string, Point>(buckets.map((bucket) => [bucket, { bucket, values: {} }]));
  for (const { bucket, name, count } of rows) {
    const values = points.get(bucket)?.values;
    if (values) values[keyOf(name)] = (values[keyOf(name)] ?? 0) + count;
  }
  const used = new Set(rows.map(({ name }) => keyOf(name)));
  return { points: [...points.values()], series: all.filter(({ key }) => used.has(key)) };
}

const asDate = (bucket: string) => new Date(`${bucket}T00:00`);
export const shortDay = (bucket: string) => asDate(bucket).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const fullDay = (bucket: string) =>
  asDate(bucket).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const formatShare = (share: number) => `${Math.round(share * 100)}%`;
