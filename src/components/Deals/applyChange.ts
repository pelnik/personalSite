import type { Listing } from './dealsApi';

export type ListingChange = Pick<Listing, 'vote'> | Pick<Listing, 'ignoredAt'> | Pick<Listing, 'public'>;

// A vote or a visibility choice is on one listing. Ignoring covers every repost of it.
export default function applyChange<T extends Listing>(listings: T[], target: Listing, change: ListingChange): T[] {
  return listings.map((listing) => {
    const matches = 'ignoredAt' in change
      ? listing.repostGroupId === target.repostGroupId
      : listing.id === target.id;
    return matches ? { ...listing, ...change } : listing;
  });
}
