// supertest must reach this test app, never another process listening on
// the same port number (#96; see tests/support/loopback.js).
const request = require('supertest');
const app = require('../../../tests/support/apiApp');

it('serves the test app on 127.0.0.1, where supertest sends requests', async () => {
  const { address, port } = app.address();
  expect(address).toBe('127.0.0.1');

  const res = await request(app).get('/api/no-such-path');

  expect(res.body).toEqual({ name: 'InvalidAPIPath', message: 'API path sent is invalid' });
  // supertest used the listening server rather than starting its own.
  expect(app.address().port).toBe(port);
});
