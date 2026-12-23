function requireUser(req, res, next) {
  if (!req.user) {
    next({
      name: 'MissingUser',
      message: 'You must be logged in to perform that action',
    });
  } else {
    next();
  }
}

// A URL id can only name a row if it's a positive integer that fits
// Postgres's integer type. Routes answer anything else with their not-found
// error, instead of passing it on and returning Postgres's error message.
function parseRowId(value) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id >= 1 && id <= 2147483647 ? id : null;
}

module.exports = {
  requireUser,
  parseRowId,
};
