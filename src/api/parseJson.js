const express = require('express');

// Express 5 leaves req.body undefined when there's no JSON body; the route
// handlers expect an object, as in Express 4.
const parseJson = (options) => [
  express.json(options),
  (req, res, next) => {
    req.body ??= {};
    next();
  },
];

module.exports = { parseJson };
