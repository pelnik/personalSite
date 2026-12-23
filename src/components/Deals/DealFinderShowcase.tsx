import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import BarTable from './charts/BarTable';
import { AccuracyChart, PickChart } from './charts/RankingCharts';
import { VOTES } from './charts/series';
import { getShowcase, type Showcase } from './dealsApi';
import { formatCents, formatPrice, matchLevel } from './format';
import '../../css/deals.css';

const STEPS = [
  ['Collect', 'My computer gathers new listings.'],
  ['Rate', "Claude reads the promising ones and estimates what they're worth."],
  ['Report', 'I get 20 to look at, each with a predicted match.'],
  ['Learn', 'My votes teach a small model what I like.'],
];

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

function progress({ votes, takeover }: Showcase) {
  if (takeover) return `It took over on ${formatDate(takeover)}, after learning from my ratings.`;
  return votes ? `So far it has ${votes.toLocaleString('en-US')} ${votes === 1 ? 'vote' : 'votes'} to learn from.` : '';
}

function RatedListing({ listing }: { listing: Showcase['recent'][number] }) {
  const { title, category, valueCents, score, vote } = listing;
  // The last bid seen, because every auction here has ended.
  const price = listing.priceType === 'bid' && listing.priceCents !== null
    ? `Last bid seen: ${formatCents(listing.priceCents)}`
    : formatPrice({ ...listing, shippingCents: null });
  const facts = [category, valueCents !== null && `Worth about ${formatCents(valueCents)}`].filter(Boolean);
  return (
    <li className="deal-card">
      <h3>{title}</h3>
      <p className="deal-price">{price}</p>
      {facts.length > 0 && <p>{facts.join(' · ')}</p>}
      <p className="deal-labels">
        {score !== null && <span>Predicted: {matchLevel(score).toLowerCase()} match</span>}
        <span>{vote === 'up' ? '👍 I liked it' : "👎 I didn't"}</span>
      </p>
    </li>
  );
}

function Results({ showcase: { recent, funnel, learning, likes, accuracy } }: { showcase: Showcase }) {
  return (
    <>
      {recent.length > 0 && (
        <>
          <h2>Recently rated</h2>
          <ul className="deal-examples">
            {recent.map((listing, index) => <RatedListing key={`${index} ${listing.title}`} listing={listing} />)}
          </ul>
        </>
      )}
      {(funnel || learning || likes || accuracy) && <h2>How it&apos;s going</h2>}
      <div className="deals-charts">
        {funnel && (
          <BarTable title="From listing to like" heading="Last 30 days" note="Most listings never reach me, which is the point."
            series={[{ key: 'count', label: 'Listings', color: VOTES[0].color }]}
            rows={[
              { name: 'Collected', values: { count: funnel.collected } },
              { name: 'Opened by Claude', values: { count: funnel.opened } },
              { name: 'Shown to me', values: { count: funnel.shown } },
              { name: 'Liked', values: { count: funnel.liked } },
            ]} />
        )}
        {learning && (
          <PickChart title="Is it learning?" weeks={learning.weeks} votes={learning.votes} picks={['top', 'random']}
            note="Each report mixes its top picks with a few chosen at random. I should like more of the top ones." />
        )}
        {likes && (
          <BarTable title="What I like" heading="Category" series={VOTES} share="Liked" rows={
            likes.map(({ name, up, down }) => ({ name, values: { up, down } }))
          } note="My thumbs up and down over the past year. Categories with only a few votes are grouped as Other." />
        )}
        {accuracy && (
          <AccuracyChart title="Claude against the model" accuracy={accuracy}
            note="Given one listing I liked and one I didn't, how often each ranks the liked one higher. 1 is perfect." />
        )}
      </div>
    </>
  );
}

// The public page about the deal finder. Without DEALS_SHOWCASE=true on the
// server, it's only the description.
export default function DealFinderShowcase() {
  const { account } = useAuth();
  const [showcase, setShowcase] = useState<Showcase | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { document.title = 'Deal Finder - Matthew Pelnik'; }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await getShowcase();
        if (active) setShowcase(result.showcase);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <SiteContentContainer>
      <div className="deals-page">
        <div className="deals-heading">
          <h1>Deal Finder</h1>
          {account?.isAdmin && <Link to="/deals">Today&apos;s report</Link>}
        </div>
        <p>
          I like a good deal, but not the searching. Most mornings, my computer collects secondhand and auction listings, and
          Claude reads the promising ones and estimates what they&apos;re worth. I get a report of 20 and give each a thumbs up or
          down.
        </p>
        <p>
          A small model learns from those votes. It only takes over the ranking once it can beat Claude&apos;s.
          {showcase && ` ${progress(showcase)}`}
        </p>
        <ol className="deal-steps">
          {STEPS.map(([name, text]) => <li key={name}><strong>{name}</strong>{text}</li>)}
        </ol>
        {failed && <p role="alert">The latest results couldn&apos;t be loaded. Try again later.</p>}
        {showcase && <Results showcase={showcase} />}
      </div>
    </SiteContentContainer>
  );
}
