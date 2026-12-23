const express = require('express');
const { checkDatabases } = require('./checkDatabases');
const { checkSchemas } = require('./migrations');
const { snapshot } = require('./metrics');
const { requireToken } = require('./requireToken');

const healthRouter = express.Router();

// GET /api/health: one check for the whole site, for uptime monitoring and
// the post-deploy check. 503 if any database is unreachable or behind.
healthRouter.get('/health', async (req, res) => {
  const checks = await checkDatabases();
  const databases = Object.fromEntries(
    Object.entries(checks).map(([name, { status }]) => [name, status])
  );

  const schemaStatuses = await checkSchemas(Object.keys(databases).filter((name) => databases[name] === 'ok'));
  const schemas = Object.fromEntries(
    Object.keys(databases).map((name) => [name, schemaStatuses[name] ?? 'error'])
  );

  const healthy = Object.values(schemas).every((status) => status === 'ok');
  res.status(healthy ? 200 : 503).send({ status: healthy ? 'ok' : 'error', databases, schemas });
});

// GET /api/metrics: the same snapshot the server logs every few minutes.
// Disabled (404) unless ADMIN_TOKEN is set, and requires that token.
healthRouter.get('/metrics', requireToken('ADMIN_TOKEN', 'Admin token required'), (req, res) => {
  res.send(snapshot());
});

module.exports = healthRouter;
