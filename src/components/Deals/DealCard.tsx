import React, { useId, useState } from 'react';
import type { ListingChange } from './applyChange';
import { errorMessage, saveIgnored, savePublic, saveVote, type Listing, type PickedAs, type Vote, type VoteReason } from './dealsApi';
import { formatCents, formatDateTime, formatPrice, matchLevel, REASONS } from './format';

const CONDITIONS = { new: 'New', like_new: 'Like new', good: 'Good condition', fair: 'Fair condition', poor: 'Poor condition' };
const PICKS = { top: null, uncertain: 'Uncertain pick', random: 'Random pick' };

type Props = {
  listing: Listing;
  token: string;
  pickedAs?: PickedAs;
  restoreLabel: string;
  onChange: (listing: Listing, change: ListingChange) => void;
};

export default function DealCard({ listing, token, pickedAs, restoreLabel, onChange }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const titleId = useId();
  const { id, title, url, vote, ignoredAt, score, valueCents, location, distanceMiles, condition, auctionEndsAt } = listing;

  // Shows the change at once and takes it back if it can't be saved. Only one
  // save runs at a time, so votes reach the server in the order they're made.
  async function save(change: ListingChange, undo: ListingChange, send: () => Promise<unknown>) {
    if (saving) return;
    setSaving(true);
    setError('');
    onChange(listing, change);
    try {
      await send();
    } catch (cause) {
      onChange(listing, undo);
      setError(`Not saved. ${errorMessage(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  const setVote = (next: Vote | null) => save({ vote: next }, { vote }, () => saveVote(token, id, next));
  // Pressing the current one again clears it.
  const toggleVote = (value: Vote['value']) => setVote(vote?.value === value ? null : { value, reason: null });
  const toggleReason = (reason: VoteReason) =>
    setVote({ value: 'down', reason: vote?.reason === reason ? null : reason });
  const setIgnored = (ignored: boolean) => save(
    { ignoredAt: ignored ? new Date().toISOString() : null }, { ignoredAt }, () => saveIgnored(token, id, ignored)
  );

  const setPublic = (isPublic: boolean) => save(
    { public: isPublic }, { public: listing.public }, () => savePublic(token, id, isPublic)
  );

  const heading = (
    <h2 id={titleId}>
      {url ? <a href={url} target="_blank" rel="noopener noreferrer">{title}</a> : title ?? 'No longer listed'}
    </h2>
  );
  const alert = error && <p role="alert" className="deal-error">{error}</p>;

  if (ignoredAt) {
    return (
      <article className="deal-card deal-card-ignored" aria-labelledby={titleId}>
        <div>
          {heading}
          <p>Ignored</p>
        </div>
        <button type="button" aria-disabled={saving} onClick={() => setIgnored(false)}>{restoreLabel}</button>
        {alert}
      </article>
    );
  }

  const facts = [
    listing.source,
    location,
    distanceMiles !== null && `${distanceMiles.toLocaleString('en-US')} mi away`,
    condition && CONDITIONS[condition],
    valueCents !== null && `Worth about ${formatCents(valueCents)}`,
  ].filter(Boolean);
  const labels = [score !== null && `${matchLevel(score)} match`, pickedAs && PICKS[pickedAs]].filter(Boolean);

  // The same rule as IS_PUBLIC in the API's db/showcase.js.
  const isPublic = listing.public ?? (listing.source === 'gsa' && listing.priceType === 'bid');
  const isRunning = listing.priceType === 'bid' && (!auctionEndsAt || new Date(auctionEndsAt) > new Date());

  return (
    <article className="deal-card" aria-labelledby={titleId}>
      {heading}
      <p className="deal-price">{formatPrice(listing)}</p>
      <p>{facts.join(' · ')}</p>
      {auctionEndsAt && (
        <p>
          {new Date(auctionEndsAt) > new Date() ? 'Ends ' : 'Ended '}
          <time dateTime={auctionEndsAt}>{formatDateTime(auctionEndsAt)}</time>
        </p>
      )}
      {listing.claudeNote && <p>{listing.claudeNote}</p>}
      {labels.length > 0 && <p className="deal-labels">{labels.map((label) => <span key={String(label)}>{label}</span>)}</p>}
      <div className="deal-buttons">
        <button type="button" aria-label="Thumbs up" aria-pressed={vote?.value === 'up'} aria-disabled={saving}
          onClick={() => toggleVote('up')}>👍</button>
        <button type="button" aria-label="Thumbs down" aria-pressed={vote?.value === 'down'} aria-disabled={saving}
          onClick={() => toggleVote('down')}>👎</button>
        <button type="button" aria-disabled={saving} onClick={() => setIgnored(true)}>Ignore</button>
      </div>
      {vote?.value === 'down' && (
        <div className="deal-buttons" role="group" aria-label="Why not?">
          {REASONS.map(([reason, label]) => (
            <button key={reason} type="button" aria-pressed={vote.reason === reason} aria-disabled={saving}
              onClick={() => toggleReason(reason)}>{label}</button>
          ))}
        </div>
      )}
      {vote && (
        <div className="deal-buttons deal-visibility">
          <button type="button" aria-disabled={saving} onClick={() => setPublic(!isPublic)}>
            {isPublic ? 'Keep private' : 'Show publicly'}
          </button>
          <span>{!isPublic ? 'Private' : isRunning ? 'Public once the auction ends' : 'Public'}</span>
        </div>
      )}
      {alert}
    </article>
  );
}
