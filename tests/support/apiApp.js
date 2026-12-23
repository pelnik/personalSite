// The /api router mounted the same way server.js mounts it, without the
// static file serving. Used with supertest: request(app).
//
// It exports an http.Server that listens on 127.0.0.1 while the requiring
// test file runs, not the Express app, so supertest can't send a request to
// another process (see loopback.js). Require it when the test file loads,
// not inside a test.
const express = require('express');
const apiRouter = require('../../src/api');
const { serveDuringFile } = require('./loopback');

const app = express();
// Must match app.js, so tests see the same req.ip and req.secure.
app.set('trust proxy', 'loopback');
app.use('/api', apiRouter);

// The /api router answers every error itself, so this only runs if a handler
// tried to respond again after a response was already sent (e.g. calling
// next() after next(error)). Tests assert that it never collects anything.
const lateErrors = [];
app.use((error, req, res, next) => {
  lateErrors.push(`${req.method} ${req.originalUrl}: ${error.message}`);
  next(error);
});

const server = serveDuringFile(app);
server.lateErrors = lateErrors;

module.exports = server;
