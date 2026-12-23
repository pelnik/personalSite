const express = require('express');
const jbRouter = require('./juicebox/api');
const fitnessRouter = require('./fitness-tracker/api');
const scentsRouter = require('./scents/api');
const authRouter = require('./auth/api');
const cwRouter = require('./cw/api');
const dealsRouter = require('./deals/api');
const dealsSyncRouter = require('./deals/api/sync');
const healthRouter = require('./health');
const diagnosticsRouter = require('./diagnostics');
const { parseJson } = require('./parseJson');

const apiRouter = express.Router();

// Before the shared parser, because this router has its own: its uploads are
// bigger than the usual 100 KB, and are only read once the token is checked.
apiRouter.use('/deals/sync', dealsSyncRouter);
apiRouter.use(parseJson());
apiRouter.use(healthRouter);
apiRouter.use(diagnosticsRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/admin', require('./admin'));
apiRouter.use('/cw', cwRouter);
apiRouter.use('/deals', dealsRouter);
apiRouter.use('/juicebox', jbRouter);
apiRouter.use('/fitness', fitnessRouter);
apiRouter.use('/scents', scentsRouter);

apiRouter.use((req, res, next) => {
  res.send({
    name: 'InvalidAPIPath',
    message: 'API path sent is invalid',
  });
});

apiRouter.use((error, req, res, next) => {
  res.status(400);
  res.send({
    name: error.name,
    message: error.message,
  });
});

module.exports = apiRouter;
