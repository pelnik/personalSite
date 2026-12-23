const { api } = require('../helpers');

describe('unknown fitness paths', () => {
  it('answer a 404 FitnessPathDoesNotExist', async () => {
    const res = await api().get('/api/fitness/unknown');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ name: 'FitnessPathDoesNotExist', message: 'Path does not exist' });
  });
});
