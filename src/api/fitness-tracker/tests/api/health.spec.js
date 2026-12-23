const { api } = require('../helpers');

describe('GET /api/fitness/health', () => {
  it('answers 200 and confirms the database is reachable', async () => {
    const res = await api().get('/api/fitness/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'All is well', db: 'ok' });
  });
});
