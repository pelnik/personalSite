const express = require('express');

const dealsRouter = express.Router();
dealsRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

dealsRouter.use('/sync', require('./sync'));

module.exports = dealsRouter;
