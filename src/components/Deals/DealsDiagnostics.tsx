import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import BarTable, { ENOUGH_VOTES } from './charts/BarTable';
import ShareLines, { type SharePoint } from './charts/ShareLines';
import StackedBars from './charts/StackedBars';
import { formatShare, fullDay, stack, type Series } from './charts/series';
import DealsHeading from './DealsHeading';
import RunCalendar, { RESULTS, type RunDay } from './RunCalendar';
import { errorMessage, getRuns, getStats, type CollectorRun, type DealsStats, type VoteCount } from './dealsApi';
import { formatDateTime, formatDuration, REASONS } from './format';
import '../../css/deals.css';

const RANGES = ['30', '90', '365'];
const VOTES: Series[] = [
  { key: 'up', label: 'Up', color: '#257de0' },
  { key: 'down', label: 'Down', color: '#f47230' },
];
const IGNORED: Series = { key: 'ignored', label: 'Ignored', color: '#c5ccd2' };
const PICKS: Series[] = [
  { key: 'top', label: 'Top', color: '#257de0' },
  { key: 'uncertain', label: 'Uncertain', color: '#00b894' },
  { key: 'random', label: 'Random', color: '#f47230' },
];
const RANKINGS: Series[] = [
  { key: 'claude', label: "Claude's rating", color: '#f47230' },
  { key: 'model', label: 'The model', color: '#257de0' },
];
const LISTINGS: Series[] = [{ key: 'count', label: 'New listings', color: '#257de0' }];
const THUMBS_DOWN: Series[] = [{ key: 'down', label: 'Thumbs down', color: '#f47230' }];

function RunTable({ runs }: { runs: CollectorRun[] }) {
  if (!runs.length) return <p>No runs</p>;
  return (
    <div className="deals-table-box" tabIndex={0} role="region" aria-label="Runs">
      <table className="deals-table deals-runs">
        <thead>
          <tr>{['Task', 'Started', 'Took', 'Pages', 'Listings', 'Result'].map((name) => <th key={name} scope="col">{name}</th>)}</tr>
        </thead>
        <tbody>
          {runs.map(({ id, task, startedAt, finishedAt, pages, listings, problem, result }) => (
            <tr key={id}>
              <th scope="row">{task}</th>
              <td><time dateTime={startedAt}>{formatDateTime(startedAt)}</time></td>
              <td>{finishedAt ? formatDuration(startedAt, finishedAt) : '–'}</td>
              <td>{pages ?? '–'}</td>
              <td>{listings ?? '–'}</td>
              <td>
                <span className={`run-square run-${result}`} aria-hidden="true">{RESULTS[result].symbol}</span>{' '}
                {problem ? `Problem: ${problem}` : RESULTS[result].label}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Charts({ stats }: { stats: DealsStats }) {
  const { unit, days, weeks } = stats;
  const buckets = unit === 'day' ? days : weeks;
  const byCategory = stack(buckets, stats.newByCategory, stats.categories);
  const bySource = stack(buckets, stats.newBySource, stats.sources);

  const votes = new Map(stats.votesByWeek.map((row) => [row.name, row]));
  const ignored = new Map(stats.ignoredByWeek.map(({ week, count }) => [week, count]));
  const votePoints = weeks.map((week) => ({
    bucket: week, values: { up: votes.get(week)?.up ?? 0, down: votes.get(week)?.down ?? 0, ignored: ignored.get(week) ?? 0 },
  }));
  const voteRows = (counts: VoteCount[]) => counts.map(({ name, up, down }) => ({ name: name ?? '', values: { up, down } }));
  const reasonNames = new Map<string | null, string>(REASONS);

  const pickPoints: SharePoint[] = weeks.map((week) => ({
    bucket: week,
    shares: Object.fromEntries(stats.votesByPick.filter((row) => row.week === week).map((row) => [row.pickedAs, {
      value: row.up / row.votes, text: `${formatShare(row.up / row.votes)} of ${row.votes}`, faint: row.votes < ENOUGH_VOTES,
    }])),
  }));
  const accuracyPoints: SharePoint[] = stats.accuracy.map(({ day, claude, model }) => ({
    bucket: day,
    shares: {
      ...(claude !== null && { claude: { value: claude, text: claude.toFixed(2) } }),
      ...(model !== null && { model: { value: model, text: model.toFixed(2) } }),
    },
  }));

  return (
    <>
      <h2>What&apos;s coming in?</h2>
      <StackedBars title="New listings by category" unit={unit} {...byCategory}
        note="Counted once, on the day first seen. Unsorted ones have no category yet." />
      <StackedBars title="New listings by site" unit={unit} {...bySource} />
      <BarTable title="New listings by interest" heading="Interest" series={LISTINGS}
        note="One found by two interests counts for both."
        rows={stats.newByInterest.map(({ name, count }) => ({ name: name ?? 'Browsing', values: { count } }))} />

      <h2>What do I like?</h2>
      <StackedBars title="Votes over time" unit="week" points={votePoints}
        series={votes.size || ignored.size ? [...VOTES, IGNORED] : []} />
      <BarTable title="Likes by category" heading="Category" series={VOTES} share="Liked" rows={voteRows(stats.votesByCategory)} />
      <BarTable title="Likes by site" heading="Site" series={VOTES} share="Liked" rows={voteRows(stats.votesBySource)} />
      <BarTable title="Why not" heading="Reason" series={THUMBS_DOWN}
        rows={stats.votesByReason.filter(({ down }) => down)
          .map(({ name, down }) => ({ name: reasonNames.get(name) ?? 'No reason given', values: { down } }))} />

      <h2>Is the ranking working?</h2>
      <ShareLines title="Share liked, by how it was picked" unit="week" points={pickPoints} series={PICKS}
        note={`Top picks should be well above random ones. Faded points have fewer than ${ENOUGH_VOTES} votes.`} />
      <ShareLines title="Accuracy of each ranking" unit="day" points={accuracyPoints} series={RANKINGS}
        format={(value) => value.toFixed(2)} reference={{ value: 0.5, label: 'Coin flip: 0.5' }}
        note="How often a liked listing ranks above a disliked one. 1 is perfect." />
    </>
  );
}

export default function DealsDiagnostics() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const range = RANGES.find((days) => days === params.get('days')) ?? RANGES[0];
  const [loaded, setLoaded] = useState<{ range: string; stats: DealsStats }>();
  const [selected, setSelected] = useState<RunDay | null>(null);
  const [runs, setRuns] = useState<CollectorRun[]>();
  const [error, setError] = useState('');
  const [runsError, setRunsError] = useState('');

  useEffect(() => { document.title = 'Deals diagnostics - Matthew Pelnik'; }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const stats = await getStats(token, range);
        if (!active) return;
        setLoaded({ range, stats });
        setError('');
      } catch (cause) {
        if (active) setError(errorMessage(cause));
      }
    }
    void load();
    return () => { active = false; };
  }, [token, range]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await getRuns(token, selected);
        if (!active) return;
        setRuns(result.runs);
        setRunsError('');
      } catch (cause) {
        if (!active) return;
        // The heading already names the new day, so don't leave another day's runs under it.
        setRuns(undefined);
        setRunsError(errorMessage(cause));
      }
    }
    void load();
    return () => { active = false; };
  }, [token, selected]);

  return (
    <SiteContentContainer>
      <div className="deals-page deals-diagnostics">
        <DealsHeading title="Diagnostics" />
        <div className="deal-buttons" role="group" aria-label="Date range">
          {RANGES.map((days) => (
            <button key={days} type="button" aria-pressed={days === range} onClick={() => setParams({ days })}>{days} days</button>
          ))}
        </div>
        {error && <p role="alert" className="deal-error">{error}</p>}
        {!loaded && !error && <p>Loading…</p>}
        {loaded && (
          <div className="deals-charts" aria-busy={loaded.range !== range}>
            <p>Since {fullDay(loaded.stats.firstDay)}. Charts start on a Monday, so every week is whole.</p>
            <h2>Are they running?</h2>
            <section className="deals-chart" aria-label="Runs by day">
              <RunCalendar tasks={loaded.stats.tasks} days={loaded.stats.days} runDays={loaded.stats.runDays}
                selected={selected} onSelect={setSelected} />
              <h3>{selected ? `${selected.task} on ${fullDay(selected.day)}` : 'Last 50 runs'}</h3>
              {selected && <button type="button" onClick={() => setSelected(null)}>Show the last 50</button>}
              {runsError && <p role="alert" className="deal-error">{runsError}</p>}
              {runs && <RunTable runs={runs} />}
            </section>
            <Charts stats={loaded.stats} />
          </div>
        )}
      </div>
    </SiteContentContainer>
  );
}
