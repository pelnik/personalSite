const request = require('supertest');
const { randomUUID } = require('node:crypto');
const app = require('../testApp');
const { createAccount, getAccountByUsername, signToken } = require('../../../auth');
const { getPublicRoutinesByUser, getAllRoutinesByUser } = require('../../db');

describe('/api/fitness/users', () => {
  let token, registeredUser;
  beforeAll(async () => {
    registeredUser = await createAccount({ username: `fitness-${randomUUID()}`, password: 'test-password' });
    token = signToken(registeredUser);
  });

  it('requires the Bearer prefix', async () => {
    const res = await request(app).get('/api/fitness/users/me').set('Authorization', `Token ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.name).toBe('AuthorizationHeaderError');
  });

  describe('GET /api/fitness/users/me', () => {
    it('sends back users data if valid token is supplied in header', async () => {
      const res = await request(app)
        .get('/api/fitness/users/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.body.username).toBeTruthy();
      expect(res.body.username).toBe(registeredUser.username);
    });
    it('rejects requests with no valid token', async () => {
      const res = await request(app).get('/api/fitness/users/me');

      expect(res.status).toBe(400);
      expect(res.body).toBeTruthy();
    });
  });

  describe('GET /api/fitness/users/:username/routines', () => {
    it('Gets a list of public routines for a particular user.', async () => {
      const userWithRoutines = await getAccountByUsername('sandra');
      const res = await request(app).get(
        `/api/fitness/users/${userWithRoutines.username}/routines`
      );
      const routinesFromDB = await getPublicRoutinesByUser(userWithRoutines);
      expect(res.body).toBeTruthy();
      expect(res.body).toEqual(routinesFromDB);
    });

    it('gets a list of all routines for the logged in user', async () => {
      const meRes = await request(app)
        .get('/api/fitness/users/me')
        .set('Authorization', `Bearer ${token}`);

      const routinesRes = await request(app).get(
        `/api/fitness/users/${meRes.body.username}/routines`
      );
      const routinesFromDB = await getAllRoutinesByUser(meRes.body);
      expect(routinesRes.body).toBeTruthy();
      expect(routinesRes.body).toEqual(routinesFromDB);
    });
  });
});
