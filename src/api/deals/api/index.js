const express = require('express');

const dealsRouter = express.Router();
dealsRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// First, so the admin check never runs on sync requests.
dealsRouter.use('/sync', require('./sync'));
dealsRouter.use(require('./admin'));

module.exports = dealsRouter;
