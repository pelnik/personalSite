import React, { useCallback, useEffect, useState } from 'react';
import { SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import DealsHeading from './DealsHeading';
import InterestForm from './InterestForm';
import SiteStatus from './SiteStatus';
import {
  deleteInterest, errorMessage, getInterests, getStatus, saveInterest, type DealsStatus, type Interest, type InterestFields,
} from './dealsApi';
import { formatAgo, formatCents } from './format';
import '../../css/deals.css';

const PRIORITIES = { high: 'High priority', normal: 'Normal priority', paused: 'Paused' };
const DEPARTMENTS = { mens: "Men's", womens: "Women's", kids: "Kids'" };

function InterestCard({ interest, onEdit, onPause, onDelete }: {
  interest: Interest; onEdit: () => void; onPause: () => Promise<void>; onDelete: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const { name, priority, category, searchTerms, sources, maxPriceCents, maxDistanceMiles, sizes, department } = interest;
  const limits = [
    maxPriceCents !== null && `Up to ${formatCents(maxPriceCents)}`,
    maxDistanceMiles !== null && `Within ${maxDistanceMiles.toLocaleString('en-US')} mi`,
    sizes.length > 0 && `${sizes.length > 1 ? 'Sizes' : 'Size'} ${sizes.join(', ')}`,
    department && DEPARTMENTS[department],
  ].filter(Boolean);

  async function act(action: () => Promise<void>) {
    setWorking(true);
    setError('');
    try {
      await action();
      setConfirming(false);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWorking(false);
    }
  }

  return (
    <article className="deal-card" aria-label={name}>
      <h2>{name}</h2>
      <p>{PRIORITIES[priority]} · {category} · {sources.length ? sources.join(', ') : 'No sites chosen'}</p>
      <p>Searches for {searchTerms.map((term) => `“${term}”`).join(', ')}</p>
      {limits.length > 0 && <p>{limits.join(' · ')}</p>}
      <p>
        {sources.length > 0 && (
          <>Last searched: {sources.map((source) => (
            `${source} ${interest.lastSearched[source] ? formatAgo(interest.lastSearched[source]) : 'never'}`
          )).join(', ')}</>
        )}
      </p>
      <p><strong>{interest.found} found, {interest.shown} shown, {interest.liked} liked</strong></p>
      {error && <p role="alert" className="deal-error">{error}</p>}
      {confirming ? (
        <div role="group" aria-label={`Delete ${name}`}>
          <p>
            Delete this and its counts? Its listings and votes stay.
            {priority !== 'paused' && ' Pausing it stops the searches and keeps the counts.'}
          </p>
          <div className="deal-buttons">
            {priority !== 'paused' && <button type="button" disabled={working} onClick={() => act(onPause)}>Pause instead</button>}
            <button type="button" disabled={working} onClick={() => act(onDelete)}>Delete it</button>
            <button type="button" disabled={working} onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="deal-buttons">
          <button type="button" onClick={onEdit}>Edit</button>
          <button type="button" onClick={() => setConfirming(true)}>Delete</button>
        </div>
      )}
    </article>
  );
}

// Without any site that has since been removed from the server's list, because
// it would be refused.
function fieldsOf(interest: Interest, knownSources: string[]): InterestFields {
  const {
    name, category, searchTerms, sourceCategories, maxPriceCents, maxDistanceMiles, sizes, department, priority,
  } = interest;
  const sources = interest.sources.filter((source) => knownSources.includes(source));
  return {
    name,
    category,
    searchTerms,
    sources,
    sourceCategories: Object.fromEntries(Object.entries(sourceCategories).filter(([source]) => sources.includes(source))),
    maxPriceCents, maxDistanceMiles, sizes, department, priority,
  };
}

export default function Interests() {
  const { token } = useAuth();
  const [data, setData] = useState<{ interests: Interest[]; categories: string[] }>();
  const [status, setStatus] = useState<DealsStatus>();
  const [error, setError] = useState('');
  // The interest whose form is open: an id, or 'new'.
  const [editing, setEditing] = useState<number | 'new' | null>(null);

  useEffect(() => { document.title = 'Interests - Matthew Pelnik'; }, []);

  const refresh = useCallback(async () => setData(await getInterests(token)), [token]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [interests, current] = await Promise.all([getInterests(token), getStatus(token)]);
        if (!active) return;
        setData(interests);
        setStatus(current);
      } catch (cause) {
        if (active) setError(errorMessage(cause));
      }
    }
    void load();
    return () => { active = false; };
  }, [token]);

  async function save(id: number | null, fields: InterestFields) {
    await saveInterest(token, id, fields);
    await refresh();
  }

  async function remove(id: number) {
    await deleteInterest(token, id);
    await refresh();
  }

  if (!data || !status) {
    return (
      <SiteContentContainer>
        <div className="deals-page">
          <DealsHeading title="Interests" />
          {error ? <p role="alert" className="deal-error">{error}</p> : <p>Loading…</p>}
        </div>
      </SiteContentContainer>
    );
  }

  const form = (interest: Interest | null) => (
    <InterestForm key={interest?.id ?? 'new'} interest={interest} categories={data.categories}
      // Every GSA auction is collected, so there's nothing to search for there.
      sources={status.sources.filter((source) => source !== 'gsa')}
      onSave={async (fields) => {
        await save(interest?.id ?? null, fields);
        setEditing(null);
      }}
      onCancel={() => setEditing(null)} />
  );

  return (
    <SiteContentContainer>
      <div className="deals-page">
        <DealsHeading title="Interests" />
        <SiteStatus tasks={status.tasks} />
        {editing === 'new' ? form(null) : (
          <div><button type="button" onClick={() => setEditing('new')}>Add an interest</button></div>
        )}
        {!data.interests.length && <p>No interests yet.</p>}
        {data.interests.map((interest) => (interest.id === editing ? form(interest) : (
          <InterestCard key={interest.id} interest={interest} onEdit={() => setEditing(interest.id)}
            onPause={() => save(interest.id, { ...fieldsOf(interest, status.sources), priority: 'paused' })}
            onDelete={() => remove(interest.id)} />
        )))}
      </div>
    </SiteContentContainer>
  );
}
