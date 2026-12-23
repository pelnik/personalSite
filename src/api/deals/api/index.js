const express = require('express');

const { showcaseRouter } = require('./showcase');

// The pages' endpoints. The script's are in sync.js, mounted separately.
const dealsRouter = express.Router();
dealsRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
// Public, so it goes before the admin routes and their login check.
dealsRouter.use(showcaseRouter);
dealsRouter.use(require('./admin'));

module.exports = dealsRouter;
