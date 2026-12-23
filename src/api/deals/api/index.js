const express = require('express');

// The pages' endpoints. The script's are in sync.js, mounted separately.
const dealsRouter = express.Router();
dealsRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
dealsRouter.use(require('./admin'));

module.exports = dealsRouter;
