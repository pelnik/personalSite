import React, { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import applyChange from './applyChange';
import DealCard from './DealCard';
import { errorMessage, getStatus, searchListings, type ListingPage } from './dealsApi';
import '../../css/deals.css';

const STATUSES = { open: 'Open', unrated: 'Unrated', up: 'Thumbs up', down: 'Thumbs down', ignored: 'Ignored', all: 'All' };
const SORTS = { score: 'Best match', newest: 'Newest', price: 'Lowest price', ending: 'Ending soonest' };

function Filter({ label, value, options, onChange }: {
  label: string; value: string; options: Record<string, string>; onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {Object.entries(options).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </label>
  );
}

export default function AllDeals() {
  const { token } = useAuth();
  // The filters live only in the URL, so Back, reload and bookmarks work.
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const [result, setResult] = useState<ListingPage>();
  const [loadedQuery, setLoadedQuery] = useState<string>();
  const [error, setError] = useState('');
  const [sources, setSources] = useState<string[]>([]);

  useEffect(() => { document.title = 'All deals - Matthew Pelnik'; }, []);

  useEffect(() => {
    let active = true;
    async function loadSources() {
      try {
        const status = await getStatus(token);
        if (active) setSources(status.sources);
      } catch {
        // Only the source filter needs them; the list's own error shows below.
      }
    }
    void loadSources();
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    async function loadListings() {
      try {
        const page = await searchListings(token, new URLSearchParams(query));
        if (!active) return;
        setResult(page);
        setError('');
      } catch (cause) {
        if (!active) return;
        setResult(undefined);
        setError(errorMessage(cause));
      }
      setLoadedQuery(query);
    }
    void loadListings();
    return () => { active = false; };
  }, [token, query]);

  // Every change but the page number starts again from the first page.
  function withParam(name: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  }
  const setFilter = (name: string, value: string) => setParams(withParam(name, value));

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter('search', String(new FormData(event.currentTarget).get('search')).trim());
  }

  const searched = params.get('search') ?? '';
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const sourceOptions = Object.fromEntries([['', 'Any source'], ...sources.map((source) => [source, source])]);

  return (
    <SiteContentContainer>
      <div className="deals-page">
        <div className="deals-heading">
          <h1>All listings</h1>
          <Link to="/deals">Today&apos;s report</Link>
        </div>
        <div className="deals-filters">
          <form role="search" onSubmit={search}>
            <input key={searched} type="search" name="search" aria-label="Search titles" placeholder="Search titles"
              maxLength={100} defaultValue={searched} />
            <button type="submit">Search</button>
          </form>
          <Filter label="Show" value={params.get('status') ?? 'open'} options={STATUSES} onChange={(value) => setFilter('status', value)} />
          <Filter label="Source" value={params.get('source') ?? ''} options={sourceOptions} onChange={(value) => setFilter('source', value)} />
          <Filter label="Sort by" value={params.get('sort') ?? 'score'} options={SORTS} onChange={(value) => setFilter('sort', value)} />
        </div>
        {error && <p role="alert" className="deal-error">{error}</p>}
        {!result && !error && <p>Loading…</p>}
        {result && (
          <>
            <p role="status">{result.total === 1 ? '1 listing' : `${result.total.toLocaleString('en-US')} listings`}</p>
            <div className="deals-list" aria-busy={loadedQuery !== query}>
              {result.listings.map((listing) => (
                <DealCard key={listing.id} listing={listing} token={token} restoreLabel="Restore"
                  onChange={(target, change) => setResult((current) => current && {
                    ...current, listings: applyChange(current.listings, target, change),
                  })} />
              ))}
            </div>
            {(pages > 1 || result.page > 1) && (
              <nav className="deals-pages" aria-label="Pages">
                {result.page > 1 && <Link to={`?${withPage(params, Math.min(result.page - 1, pages))}`}>Previous</Link>}
                <span>Page {result.page} of {pages}</span>
                {result.page < pages && <Link to={`?${withPage(params, result.page + 1)}`}>Next</Link>}
              </nav>
            )}
          </>
        )}
      </div>
    </SiteContentContainer>
  );
}

function withPage(params: URLSearchParams, page: number) {
  const next = new URLSearchParams(params);
  if (page > 1) next.set('page', String(page));
  else next.delete('page');
  return next;
}
