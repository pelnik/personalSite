const client = require('./client');

// The latest schema, for fresh local and test databases. Production is built
// by migrations.js; schema.spec.js checks that both make the same tables.
async function createDealsTables(db = client) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS model_runs (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      kind TEXT NOT NULL CHECK (kind IN ('claude', 'model')),
      vote_count INTEGER NOT NULL,
      metrics JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      source TEXT NOT NULL,
      source_id TEXT NOT NULL,
      url TEXT,
      title TEXT,
      title_key TEXT NOT NULL,
      description TEXT,
      category TEXT,
      price_cents INTEGER,
      shipping_cents INTEGER,
      price_type TEXT NOT NULL CHECK (price_type IN ('fixed', 'bid')),
      condition TEXT CHECK (condition IN ('new', 'like_new', 'good', 'fair', 'poor')),
      value_cents INTEGER,
      claude_rating SMALLINT CHECK (claude_rating BETWEEN 1 AND 5),
      claude_note TEXT,
      location TEXT,
      distance_miles INTEGER,
      auction_ends_at TIMESTAMPTZ,
      first_seen_at TIMESTAMPTZ NOT NULL,
      last_seen_at TIMESTAMPTZ NOT NULL,
      opened_at TIMESTAMPTZ,
      repost_group_id INTEGER NOT NULL REFERENCES listings(id),
      ignored_at TIMESTAMPTZ,
      score DOUBLE PRECISION,
      interest_score DOUBLE PRECISION,
      offer_score DOUBLE PRECISION,
      model_run_id INTEGER REFERENCES model_runs(id),
      trimmed_at TIMESTAMPTZ,
      size TEXT,
      department TEXT CHECK (department IN ('mens', 'womens', 'kids')),
      found_by_browsing BOOLEAN NOT NULL DEFAULT false,
      -- Whether the public page may show it; null leaves that to the rule in showcase.js.
      public BOOLEAN,
      UNIQUE (source, source_id)
    );
    CREATE INDEX IF NOT EXISTS listings_repost ON listings (source, title_key, location);
    CREATE INDEX IF NOT EXISTS listings_repost_group ON listings (repost_group_id);
    CREATE INDEX IF NOT EXISTS listings_last_seen ON listings (last_seen_at);
    -- For the charts: they read a year of listings, but only these columns.
    CREATE INDEX IF NOT EXISTS listings_new ON listings (first_seen_at) INCLUDE (id, source, category, found_by_browsing);
    CREATE INDEX IF NOT EXISTS listings_ignored ON listings (ignored_at) INCLUDE (repost_group_id) WHERE ignored_at IS NOT NULL;
    CREATE TABLE IF NOT EXISTS price_changes (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      price_cents INTEGER NOT NULL,
      seen_at TIMESTAMPTZ NOT NULL,
      UNIQUE (listing_id, seen_at)
    );
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS impressions (
      report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      repost_group_id INTEGER NOT NULL,
      position SMALLINT NOT NULL,
      picked_as TEXT NOT NULL CHECK (picked_as IN ('top', 'uncertain', 'random')),
      score DOUBLE PRECISION,
      model_run_id INTEGER REFERENCES model_runs(id),
      price_cents INTEGER,
      PRIMARY KEY (report_id, listing_id)
    );
    CREATE INDEX IF NOT EXISTS impressions_repost_group ON impressions (repost_group_id);
    CREATE TABLE IF NOT EXISTS votes (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      value TEXT NOT NULL CHECK (value IN ('up', 'down', 'cleared')),
      reason TEXT CHECK (reason IN ('not_interested', 'too_expensive', 'bad_condition', 'too_far', 'have_one')),
      price_cents INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CHECK (reason IS NULL OR value = 'down')
    );
    CREATE INDEX IF NOT EXISTS votes_listing ON votes (listing_id, id DESC);
    CREATE TABLE IF NOT EXISTS collector_runs (
      id TEXT PRIMARY KEY,
      task TEXT NOT NULL,
      source TEXT NOT NULL,
      started_at TIMESTAMPTZ NOT NULL,
      finished_at TIMESTAMPTZ,
      pages INTEGER,
      listings INTEGER,
      problem TEXT
    );
    CREATE TABLE IF NOT EXISTS interests (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      search_terms TEXT[] NOT NULL,
      sources TEXT[] NOT NULL,
      source_categories JSONB NOT NULL,
      max_price_cents INTEGER,
      max_distance_miles INTEGER,
      sizes TEXT[] NOT NULL,
      department TEXT CHECK (department IN ('mens', 'womens', 'kids')),
      priority TEXT NOT NULL CHECK (priority IN ('high', 'normal', 'paused')),
      last_searched JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS interests_name ON interests (lower(name));
    CREATE TABLE IF NOT EXISTS listing_interests (
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      interest_id INTEGER NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
      PRIMARY KEY (listing_id, interest_id)
    );
    CREATE INDEX IF NOT EXISTS listing_interests_interest ON listing_interests (interest_id);
  `);
}

async function dropDealsTables() {
  await client.query(`
    DROP TABLE IF EXISTS
      listing_interests, interests, collector_runs, votes, impressions, reports, price_changes, listings, model_runs
  `);
}

module.exports = { createDealsTables, dropDealsTables };
