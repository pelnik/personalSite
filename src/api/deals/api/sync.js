const express = require('express');
const { parseJson } = require('../../parseJson');
const { requireToken } = require('../../requireToken');
const {
  saveListings, getSyncListings, trimListings, saveRun, getVotes, createModelRun, saveScores, getActiveInterests, saveSearches,
} = require('../db');
const { invalid } = require('../lib/fail');
const { cleanListing } = require('../lib/listing');
const { getSources } = require('../lib/sources');
const { cleanText } = require('../lib/text');
const { MAX_ID, isId, isPlainObject, isTime, isWhole, queryInteger } = require('../lib/validate');

const MAX_LISTINGS = 100;
// Room for a full batch with every text field at its longest.
const MAX_BODY = '4mb';
const MAX_SCORES = 500;
const CLOCK_SKEW_MS = 60 * 60 * 1000;

// Uploads from the script on Matt's Mac. It has its own token because a site
// login expires after a week, and the token works nowhere else.
const syncRouter = express.Router();
syncRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
syncRouter.use(requireToken('DEALS_SYNC_TOKEN', 'Deals sync token required'), parseJson({ limit: MAX_BODY }));

function readTime(value, name) {
  if (!isTime(value)) throw invalid(`${name} must be a date and time with a time zone`);
  return new Date(value);
}

const optional = (value, check) => value === null || check(value);

function readRun(body) {
  const { task, source, startedAt, finishedAt, pages, listings, problem } = body;
  if (typeof task !== 'string' || !/^[a-z0-9-]{1,50}$/.test(task)) throw invalid('Invalid task');
  if (!getSources().has(source)) throw invalid('Unknown source');

  const run = { task, source, started_at: readTime(startedAt, 'startedAt') };
  if (finishedAt !== undefined) {
    run.finished_at = finishedAt === null ? null : readTime(finishedAt, 'finishedAt');
    if (run.finished_at && run.finished_at < run.started_at) throw invalid('finishedAt is before startedAt');
  }
  for (const [name, value] of Object.entries({ pages, listings })) {
    if (value === undefined) continue;
    if (!optional(value, (count) => isWhole(count, 0, MAX_ID))) throw invalid(`${name} must be a whole number`);
    run[name] = value;
  }
  if (problem !== undefined) {
    if (!optional(problem, (text) => typeof text === 'string')) throw invalid('problem must be text');
    run.problem = cleanText(problem, 500) ?? null;
  }
  return run;
}

syncRouter.put('/runs/:id', async (req, res, next) => {
  try {
    if (!/^[\w.:-]{1,100}$/.test(req.params.id)) return next(invalid('Invalid run id'));
    const run = await saveRun(req.params.id, readRun(req.body));
    if (req.body.finishedAt) await trimListings();
    return res.send({ run });
  } catch (error) { return next(error); }
});

syncRouter.post('/listings', async (req, res, next) => {
  try {
    const seenAt = readTime(req.body.seenAt, 'seenAt');
    // Later uploads would be skipped as older until the date passed.
    if (seenAt - Date.now() > CLOCK_SKEW_MS) return next(invalid('seenAt is in the future'));

    const { listings } = req.body;
    if (!Array.isArray(listings) || listings.length > MAX_LISTINGS) {
      return next(invalid(`listings must be a list of up to ${MAX_LISTINGS}`));
    }

    const sources = getSources();
    const checked = listings.map((listing) => cleanListing(listing, sources));
    const refused = checked.filter(({ reason }) => reason);
    const { saved, skipped, rejected } = await saveListings(checked.filter(({ reason }) => !reason), seenAt);
    return res.send({ saved, skipped, rejected: [...refused, ...rejected] });
  } catch (error) { return next(error); }
});

syncRouter.get('/listings', async (req, res, next) => {
  try {
    const after = queryInteger(req.query, 'after', { min: 0, max: MAX_ID, fallback: 0 });
    const limit = queryInteger(req.query, 'limit', { min: 1, max: 500, fallback: 500 });
    return res.send({ listings: await getSyncListings(after, limit) });
  } catch (error) { return next(error); }
});

syncRouter.get('/votes', async (req, res, next) => {
  try {
    const after = queryInteger(req.query, 'after', { min: 0, max: MAX_ID, fallback: 0 });
    const limit = queryInteger(req.query, 'limit', { min: 1, max: 1000, fallback: 1000 });
    return res.send({ votes: await getVotes(after, limit) });
  } catch (error) { return next(error); }
});

syncRouter.post('/model-runs', async (req, res, next) => {
  try {
    const { kind, voteCount, metrics } = req.body;
    if (!['claude', 'model'].includes(kind)) return next(invalid('kind must be claude or model'));
    if (!isWhole(voteCount, 0, MAX_ID)) return next(invalid('voteCount must be a whole number'));
    if (!isPlainObject(metrics)) return next(invalid('metrics must be an object'));
    return res.send(await createModelRun({ kind, voteCount, metrics }));
  } catch (error) { return next(error); }
});

const isScore = (value) => value === undefined || value === null
  || (typeof value === 'number' && value >= 0 && value <= 1);

syncRouter.post('/scores', async (req, res, next) => {
  try {
    const { modelRunId, scores } = req.body;
    if (!isId(modelRunId)) return next(invalid('Invalid modelRunId'));
    if (!Array.isArray(scores) || scores.length > MAX_SCORES) {
      return next(invalid(`scores must be a list of up to ${MAX_SCORES}`));
    }
    const valid = scores.every((entry) => isPlainObject(entry) && isId(entry.id)
      && isScore(entry.score) && isScore(entry.interestScore) && isScore(entry.offerScore));
    if (!valid) return next(invalid('Each score needs an id and numbers from 0 to 1'));

    const saved = await saveScores(modelRunId, scores);
    if (saved === null) return next(invalid('Unknown modelRunId'));
    return res.send({ saved });
  } catch (error) { return next(error); }
});

syncRouter.get('/interests', async (req, res, next) => {
  try {
    return res.send({ interests: await getActiveInterests() });
  } catch (error) { return next(error); }
});

syncRouter.post('/searches', async (req, res, next) => {
  try {
    const { source, interestIds } = req.body;
    if (!getSources().has(source)) return next(invalid('Unknown source'));
    const searchedAt = readTime(req.body.searchedAt, 'searchedAt');
    if (searchedAt - Date.now() > CLOCK_SKEW_MS) return next(invalid('searchedAt is in the future'));
    if (!Array.isArray(interestIds) || !interestIds.every(isId)) return next(invalid('interestIds must be a list of ids'));
    return res.send({ updated: await saveSearches(source, searchedAt, interestIds) });
  } catch (error) { return next(error); }
});

// Nothing under /sync falls through to the routes for people.
syncRouter.use((req, res) => {
  res.status(404).send({ name: 'InvalidAPIPath', message: 'API path sent is invalid' });
});

module.exports = syncRouter;
