const express = require('express');
const { getShowcase } = require('../db');

const CACHE_MS = 10 * 60 * 1000;
let cached;

async function load(entry) {
  try {
    return await getShowcase();
  } catch (error) {
    // The next request tries again.
    if (cached === entry) cached = undefined;
    throw error;
  }
}

// Keeps the promise, not just its result, so visitors who arrive together
// share one set of queries.
function getCached() {
  if (!cached || cached.expiresAt <= Date.now()) {
    cached = { expiresAt: Date.now() + CACHE_MS };
    cached.showcase = load(cached);
  }
  return cached.showcase;
}

// Call after any change to what visitors may see.
function clearShowcase() {
  cached = undefined;
}

const showcaseRouter = express.Router();

showcaseRouter.get('/showcase', async (req, res, next) => {
  try {
    return res.send({ showcase: process.env.DEALS_SHOWCASE === 'true' ? await getCached() : null });
  } catch (error) { return next(error); }
});

module.exports = { showcaseRouter, clearShowcase };
