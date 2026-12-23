const client = require('./client');

const RUN_COLUMNS = `id, task, source, started_at AS "startedAt", finished_at AS "finishedAt",
  pages, listings, problem`;

// `run` holds only the columns the script sent, so finishing a run doesn't
// clear what was recorded when it started.
async function saveRun(id, run) {
  const row = { id, ...run };
  const columns = Object.keys(row);
  const { rows: [saved] } = await client.query(
    `INSERT INTO collector_runs (${columns.join(', ')}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
     ON CONFLICT (id) DO UPDATE SET ${columns.map((column) => `${column} = EXCLUDED.${column}`).join(', ')}
     RETURNING ${RUN_COLUMNS}`,
    Object.values(row)
  );
  return saved;
}

async function getVotes(after, limit) {
  const { rows } = await client.query(
    `SELECT id, listing_id AS "listingId", value, reason, price_cents AS "priceCents", created_at AS "createdAt"
     FROM votes WHERE id > $1 ORDER BY id LIMIT $2`,
    [after, limit]
  );
  return rows;
}

async function createModelRun({ kind, voteCount, metrics }) {
  const { rows: [run] } = await client.query(
    'INSERT INTO model_runs (kind, vote_count, metrics) VALUES ($1, $2, $3) RETURNING id',
    [kind, voteCount, metrics]
  );
  return run;
}

// Returns how many listings were scored, or null if there's no such model run.
async function saveScores(modelRunId, scores) {
  const { rows: [run] } = await client.query('SELECT 1 FROM model_runs WHERE id = $1', [modelRunId]);
  if (!run) return null;

  const { rowCount } = await client.query(
    `UPDATE listings l
     SET score = s.score, interest_score = s.interest_score, offer_score = s.offer_score, model_run_id = $1
     FROM unnest($2::int[], $3::float8[], $4::float8[], $5::float8[]) AS s(id, score, interest_score, offer_score)
     WHERE l.id = s.id`,
    [
      modelRunId,
      scores.map(({ id }) => id),
      scores.map(({ score }) => score ?? null),
      scores.map(({ interestScore }) => interestScore ?? null),
      scores.map(({ offerScore }) => offerScore ?? null),
    ]
  );
  return rowCount;
}

module.exports = { saveRun, getVotes, createModelRun, saveScores };
