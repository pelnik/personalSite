// Starts test apps on 127.0.0.1 for supertest (#96).
//
// Given an Express app, supertest's request(app) starts it on a random port
// on every interface (::), then sends the request to 127.0.0.1 on that port.
// On macOS another process can already be listening on 127.0.0.1 on the same
// port number (both binds succeed), and the request goes to that process
// instead: another checkout's server, a preview server, a browser. The test
// then sees that process's answer, such as a 404.
//
// Listening on 127.0.0.1 ourselves fails if the port is taken, so the OS never
// hands out a port someone else has there. supertest uses a server that's
// already listening as it is, without starting or closing it.
const http = require('http');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

function close(server) {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(() => resolve()));
}

// For a module loaded when a test file loads (not inside a test): the server
// listens before the file's tests run and closes after them. Pass the result
// to supertest's request().
//
// Jest runs afterAll hooks in the order they were registered, and these are
// registered when the module is required, usually before the test file's own
// hooks. So the server is already closed in the file's afterAll hooks: don't
// send requests from them (supertest would quietly start its own server on
// every interface again).
function serveDuringFile(app) {
  const server = http.createServer(app);
  beforeAll(() => listen(server));
  afterAll(() => close(server));
  return server;
}

// For an app built inside a test: resolves to a listening server. The caller
// closes it with close(server).
function serve(app) {
  return listen(http.createServer(app));
}

module.exports = { serveDuringFile, serve, close };
