const express = require('express');
const { authenticate, requireAdmin } = require('../../auth');
const {
  buildReport, searchListings, addVote, setIgnored, getTaskStatus, getInterests, saveInterest, deleteInterest, getStats, getRuns,
  setPublic, STATUS_FILTERS, SORT_ORDERS,
} = require('../db');
const { CATEGORIES } = require('../lib/categories');
const { fail, invalid } = require('../lib/fail');
const { cleanInterest } = require('../lib/interest');
const { getSources } = require('../lib/sources');
const { isDay, isId, isTimeZone, queryInteger } = require('../lib/validate');
const { clearShowcase } = require('./showcase');

const REASONS = ['not_interested', 'too_expensive', 'bad_condition', 'too_far', 'have_one'];
const notFound = fail('DealNotFoundError', 'No listing with that id');
const interestNotFound = fail('InterestNotFoundError', 'No interest with that id');

const dealsAdminRouter = express.Router();
dealsAdminRouter.use(authenticate(), requireAdmin);

dealsAdminRouter.param('id', (req, res, next, value) => {
  const id = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
  if (!isId(id)) return next(invalid('Invalid id'));
  req.itemId = id;
  return next();
});

dealsAdminRouter.post('/reports', async (req, res, next) => {
  try {
    const { timeZone, onlyIfNewDay = false } = req.body;
    if (typeof onlyIfNewDay !== 'boolean') return next(invalid('onlyIfNewDay must be true or false'));
    // The server runs in UTC, so only the browser knows when the day changes.
    if ((onlyIfNewDay || timeZone !== undefined) && !isTimeZone(timeZone)) return next(invalid('Invalid time zone'));
    return res.send({ report: await buildReport(onlyIfNewDay ? timeZone : undefined) });
  } catch (error) { return next(error); }
});

function queryChoice(query, name, choices, fallback) {
  const { [name]: value = fallback } = query;
  if (value !== undefined && !choices.includes(value)) throw invalid(`Unknown ${name}`);
  return value;
}

dealsAdminRouter.get('/listings', async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    if (typeof search !== 'string' || search.length > 100) return next(invalid('Search for up to 100 characters'));
    return res.send(await searchListings({
      search: search.trim(),
      source: queryChoice(req.query, 'source', [...getSources().keys()]),
      status: queryChoice(req.query, 'status', Object.keys(STATUS_FILTERS), 'open'),
      sort: queryChoice(req.query, 'sort', Object.keys(SORT_ORDERS), 'score'),
      page: queryInteger(req.query, 'page', { min: 1, max: 100000, fallback: 1 }),
    }));
  } catch (error) { return next(error); }
});

dealsAdminRouter.post('/listings/:id/votes', async (req, res, next) => {
  try {
    const { value, reason = null } = req.body;
    if (!['up', 'down', 'cleared'].includes(value)) return next(invalid('value must be up, down or cleared'));
    if (reason !== null && (value !== 'down' || !REASONS.includes(reason))) return next(invalid('Invalid reason'));
    const vote = await addVote(req.itemId, value, reason);
    clearShowcase();
    return vote ? res.send({ vote }) : next(notFound);
  } catch (error) { return next(error); }
});

dealsAdminRouter.put('/listings/:id/ignored', async (req, res, next) => {
  try {
    const { ignored } = req.body;
    if (typeof ignored !== 'boolean') return next(invalid('ignored must be true or false'));
    const found = await setIgnored(req.itemId, ignored);
    clearShowcase();
    return found ? res.send({ ignored }) : next(notFound);
  } catch (error) { return next(error); }
});

dealsAdminRouter.put('/listings/:id/public', async (req, res, next) => {
  try {
    const { public: isPublic } = req.body;
    if (![true, false, null].includes(isPublic)) return next(invalid('public must be true, false or null'));
    const found = await setPublic(req.itemId, isPublic);
    clearShowcase();
    return found ? res.send({ public: isPublic }) : next(notFound);
  } catch (error) { return next(error); }
});

dealsAdminRouter.get('/interests', async (req, res, next) => {
  try {
    return res.send({ interests: await getInterests(), categories: CATEGORIES });
  } catch (error) { return next(error); }
});

dealsAdminRouter.post('/interests', async (req, res, next) => {
  try {
    return res.send({ id: await saveInterest(cleanInterest(req.body, getSources())) });
  } catch (error) { return next(error); }
});

dealsAdminRouter.put('/interests/:id', async (req, res, next) => {
  try {
    const id = await saveInterest(cleanInterest(req.body, getSources()), req.itemId);
    return id ? res.send({ id }) : next(interestNotFound);
  } catch (error) { return next(error); }
});

dealsAdminRouter.delete('/interests/:id', async (req, res, next) => {
  try {
    return await deleteInterest(req.itemId) ? res.send({ id: req.itemId }) : next(interestNotFound);
  } catch (error) { return next(error); }
});

dealsAdminRouter.get('/stats', async (req, res, next) => {
  try {
    const days = Number(queryChoice(req.query, 'days', ['30', '90', '365'], '30'));
    if (!isTimeZone(req.query.timeZone)) return next(invalid('Invalid time zone'));
    // The lists give the charts a fixed order, so a category keeps its color.
    return res.send({
      categories: CATEGORIES, sources: [...getSources().keys()], ...await getStats(days, req.query.timeZone),
    });
  } catch (error) { return next(error); }
});

dealsAdminRouter.get('/runs', async (req, res, next) => {
  try {
    const { day, task, timeZone } = req.query;
    if (day !== undefined && (!isDay(day) || !isTimeZone(timeZone))) return next(invalid('Invalid day or time zone'));
    if (task !== undefined && typeof task !== 'string') return next(invalid('Invalid task'));
    return res.send({ runs: await getRuns({ day, task, timeZone }) });
  } catch (error) { return next(error); }
});

dealsAdminRouter.get('/status', async (req, res, next) => {
  try {
    return res.send({ sources: [...getSources().keys()], tasks: await getTaskStatus() });
  } catch (error) { return next(error); }
});

module.exports = dealsAdminRouter;
