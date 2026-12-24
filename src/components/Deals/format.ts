import type { Listing, VoteReason } from './dealsApi';

export const REASONS: [VoteReason, string][] = [
  ['not_interested', 'Not interested'],
  ['too_expensive', 'Too expensive'],
  ['bad_condition', 'Bad condition'],
  ['too_far', 'Too far'],
  ['have_one', 'Have one'],
];

export function formatCents(cents: number) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0,
  });
}

export function formatPrice({ priceType, priceCents, shippingCents }: Pick<Listing, 'priceType' | 'priceCents' | 'shippingCents'>) {
  if (priceCents === null) return priceType === 'bid' ? 'No bid shown' : 'No price shown';
  const price = priceType === 'bid' ? `Current bid ${formatCents(priceCents)}` : formatCents(priceCents);
  if (shippingCents === null) return price;
  return `${price} ${shippingCents ? `+ ${formatCents(shippingCents)} shipping` : 'with free shipping'}`;
}

export function matchLevel(score: number) {
  if (score >= 0.6) return 'High';
  return score >= 0.3 ? 'Medium' : 'Low';
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });

export function formatAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 48 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  return relative.format(-Math.round(minutes / 60 / 24), 'day');
}

export function formatDuration(startedAt: string, finishedAt: string) {
  const seconds = Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000);
  if (seconds < 90) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`;
}
