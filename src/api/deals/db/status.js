const client = require('./client');

// One row per task that ran in the last 90 days. `quiet` means nothing has
// finished for two days, counting from its first run if none ever has.
async function getTaskStatus() {
  const { rows } = await client.query(`
    WITH recent AS (SELECT * FROM collector_runs WHERE started_at > now() - interval '90 days')
    SELECT task.task, task.source,
      CASE WHEN run.finished_at IS NOT NULL THEN json_build_object(
        'finishedAt', run.finished_at, 'pages', run.pages, 'listings', run.listings, 'problem', run.problem
      ) END AS "lastRun",
      CASE WHEN trouble.problem IS NOT NULL THEN json_build_object(
        'problem', trouble.problem, 'startedAt', trouble.started_at
      ) END AS "lastProblem",
      COALESCE(run.finished_at, task.first_started_at) < now() - interval '2 days' AS quiet
    FROM (
      SELECT DISTINCT ON (task) task, source, min(started_at) OVER (PARTITION BY task) AS first_started_at
      FROM recent ORDER BY task, started_at DESC
    ) task
    LEFT JOIN LATERAL (
      SELECT * FROM recent WHERE recent.task = task.task AND finished_at IS NOT NULL
      ORDER BY finished_at DESC LIMIT 1
    ) run ON true
    LEFT JOIN LATERAL (
      SELECT * FROM recent WHERE recent.task = task.task AND problem IS NOT NULL
      ORDER BY started_at DESC LIMIT 1
    ) trouble ON true
    ORDER BY task.task
  `);
  return rows;
}

module.exports = { getTaskStatus };
