/**
 * Test App for Supertest
 *
 * This creates a minimal Express app that mounts the fitness router.
 * Supertest uses this directly without needing a running server.
 */
require('dotenv').config();
const express = require('express');
const fitnessRouter = require('../api');

const { serveDuringFile } = require('../../../../tests/support/loopback');

const app = express();

// Parse JSON request bodies (required for POST/PATCH/DELETE)
app.use(express.json());

// Mount the fitness router at the same path as in production
app.use('/api/fitness', fitnessRouter);

// Listens on 127.0.0.1 while the test file runs (#96; see loopback.js).
module.exports = serveDuringFile(app);
