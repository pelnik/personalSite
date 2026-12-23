const client = require('./client');

// Every chart starts on a Monday, so each one covers the same days and no week
// is cut short. $1 is the time zone everywhere, because the server is in UTC.
async function getRange(days, timeZone) {
  const { rows: [range] } = await client.query(
    `SELECT first_day::text AS "firstDay", today::text, first_day::timestamp AT TIME ZONE $1 AS start,
       ARRAY(SELECT day::date::text FROM generate_series(first_day, today, interval '1 day') day ORDER BY day) AS days,
       ARRAY(SELECT day::date::text FROM generate_series(first_day, today, interval '7 days') day ORDER BY day) AS weeks
     FROM (
       SELECT today, date_trunc('week', today - $2::int + 1)::date AS first_day
       FROM (SELECT (now() AT TIME ZONE $1)::date AS today) now
     ) range`,
    [timeZone, days]
  );
  return range;
}

// A listing's own category, or else that of the first interest that found it.
const CATEGORY = "COALESCE(l.category, i.category, 'Unsorted')";
const FIRST_INTEREST = `LEFT JOIN interests i ON i.id = (
  SELECT min(interest_id) FROM listing_interests WHERE listing_id = l.id AND l.category IS NULL
)`;

// Each listing's latest vote counts, on the day it was made.
const COUNTED_VOTES = `
  counted AS (
    SELECT vote.*, l.source, l.repost_group_id, ${CATEGORY} AS category,
      date_trunc('week', vote.created_at AT TIME ZONE $1)::date AS week
    FROM (SELECT DISTINCT ON (listing_id) * FROM votes ORDER BY listing_id, id DESC) vote
    JOIN listings l ON l.id = vote.listing_id ${FIRST_INTEREST}
    WHERE vote.value <> 'cleared' AND vote.created_at >= $2
  )`;

const RUN_RESULT = `CASE
  WHEN problem IS NOT NULL THEN 'problem'
  WHEN finished_at IS NOT NULL THEN 'worked'
  WHEN started_at < now() - interval '2 hours' THEN 'unfinished'
  ELSE 'running'
END`;

// The result of each day that had a run. A problem shows even if a later run
// that day worked; otherwise the best result does.
async function getRunDays(timeZone, start) {
  const { rows } = await client.query(
    `SELECT task, day::text, (ARRAY_AGG(result ORDER BY array_position(
       ARRAY['problem', 'worked', 'unfinished', 'running'], result)))[1] AS result
     FROM (
       SELECT task, (started_at AT TIME ZONE $1)::date AS day, ${RUN_RESULT} AS result
       FROM collector_runs WHERE started_at >= $2
     ) runs
     GROUP BY task, day ORDER BY task, day`,
    [timeZone, start]
  );
  return rows;
}

// Every task from the last 90 days or the range, whichever is longer, so one
// that stopped running keeps its row.
async function getTasks(start) {
  const { rows } = await client.query(
    `SELECT DISTINCT task FROM collector_runs WHERE started_at >= LEAST($1, now() - interval '90 days') ORDER BY task`,
    [start]
  );
  return rows.map(({ task }) => task);
}

async function getRuns({ day, task, timeZone }) {
  const { rows } = await client.query(
    `SELECT id, task, source, started_at AS "startedAt", finished_at AS "finishedAt", pages, listings, problem,
       ${RUN_RESULT} AS result
     FROM collector_runs
     WHERE ($1::text IS NULL OR task = $1)
       AND ($2::date IS NULL OR (started_at >= $2::date::timestamp AT TIME ZONE $3
         AND started_at < ($2::date + 1)::timestamp AT TIME ZONE $3))
     ORDER BY started_at DESC, id LIMIT 50`,
    [task ?? null, day ?? null, timeZone ?? 'UTC']
  );
  return rows;
}

// Trimmed listings count too, so old totals don't shrink.
async function countNewListings(by, unit, timeZone, start) {
  const { rows } = await client.query(
    `SELECT date_trunc('${unit}', l.first_seen_at AT TIME ZONE $1)::date::text AS bucket, ${by} AS name, count(*)::int
     FROM listings l ${FIRST_INTEREST} WHERE l.first_seen_at >= $2
     GROUP BY 1, 2 ORDER BY 1, 2`,
    [timeZone, start]
  );
  return rows;
}

// A listing found by two interests counts for both. `name` is null for the
// ones found by browsing.
async function countNewByInterest(start) {
  const { rows } = await client.query(
    `SELECT i.name, count(*)::int
     FROM listings l JOIN listing_interests link ON link.listing_id = l.id JOIN interests i ON i.id = link.interest_id
     WHERE l.first_seen_at >= $1 GROUP BY i.id
     UNION ALL
     SELECT NULL, count(*)::int FROM listings l WHERE l.found_by_browsing AND l.first_seen_at >= $1 HAVING count(*) > 0
     ORDER BY count DESC, name`,
    [start]
  );
  return rows;
}

async function countVotes(by, timeZone, start) {
  const { rows } = await client.query(
    `WITH ${COUNTED_VOTES}
     SELECT ${by}::text AS name, count(*) FILTER (WHERE value = 'up')::int AS up,
       count(*) FILTER (WHERE value = 'down')::int AS down
     FROM counted GROUP BY ${by} ORDER BY count(*) DESC, name`,
    [timeZone, start]
  );
  return rows;
}

// Reposts are ignored together, so a group counts once.
async function countIgnored(timeZone, start) {
  const { rows } = await client.query(
    `SELECT date_trunc('week', ignored_at AT TIME ZONE $1)::date::text AS week, count(DISTINCT repost_group_id)::int
     FROM listings WHERE ignored_at >= $2 GROUP BY 1`,
    [timeZone, start]
  );
  return rows;
}

// A vote counts for the way its listing was picked the last time it was shown.
async function countVotesByPick(timeZone, start) {
  const { rows } = await client.query(
    `WITH ${COUNTED_VOTES}
     SELECT week::text, pick.picked_as AS "pickedAs", count(*) FILTER (WHERE value = 'up')::int AS up, count(*)::int AS votes
     FROM counted CROSS JOIN LATERAL (
       SELECT i.picked_as FROM impressions i JOIN reports r ON r.id = i.report_id
       WHERE i.repost_group_id = counted.repost_group_id AND i.listing_id = counted.listing_id
         AND r.created_at <= counted.created_at
       ORDER BY i.report_id DESC LIMIT 1
     ) pick
     GROUP BY 1, 2 ORDER BY 1, 2`,
    [timeZone, start]
  );
  return rows;
}

const metric = (name) => `CASE WHEN jsonb_typeof(metrics -> '${name}') = 'number' THEN (metrics ->> '${name}')::float8 END`;

// The day's last comparison of the two rankings.
async function getAccuracy(timeZone, start) {
  const { rows } = await client.query(
    `SELECT DISTINCT ON (day) day::text, claude, model FROM (
       SELECT id, (created_at AT TIME ZONE $1)::date AS day, ${metric('claudeAuc')} AS claude, ${metric('modelAuc')} AS model
       FROM model_runs WHERE created_at >= $2
     ) runs
     WHERE claude IS NOT NULL OR model IS NOT NULL
     ORDER BY day, id DESC`,
    [timeZone, start]
  );
  return rows;
}

// One query at a time: the server has one CPU and little memory.
async function getStats(days, timeZone) {
  const { start, ...range } = await getRange(days, timeZone);
  const unit = days <= 30 ? 'day' : 'week';
  return {
    ...range,
    unit,
    tasks: await getTasks(start),
    runDays: await getRunDays(timeZone, start),
    newByCategory: await countNewListings(CATEGORY, unit, timeZone, start),
    newBySource: await countNewListings('l.source', unit, timeZone, start),
    newByInterest: await countNewByInterest(start),
    votesByWeek: await countVotes('week', timeZone, start),
    ignoredByWeek: await countIgnored(timeZone, start),
    votesByCategory: await countVotes('category', timeZone, start),
    votesBySource: await countVotes('source', timeZone, start),
    votesByReason: await countVotes('reason', timeZone, start),
    votesByPick: await countVotesByPick(timeZone, start),
    accuracy: await getAccuracy(timeZone, start),
  };
}

module.exports = { getStats, getRuns, getRange, countVotes, countVotesByPick, getAccuracy };
