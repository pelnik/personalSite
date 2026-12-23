// Fitness has no register or login routes since #90: accounts come from the
// shared auth module, and these routes read the fitness profile.
const { getPublicRoutinesByUser } = require('../../db');
const { api, auth, createTestUser, createTestRoutine, createUserWithRoutines } = require('../helpers');

const missingUser = { name: 'MissingUser', message: 'You must be logged in to perform that action' };

describe('GET /api/fitness/users/me', () => {
  it('answers 200 with the user and allMyRoutines, including the private routine', async () => {
    const { user, publicRoutine, privateRoutine } = await createUserWithRoutines();

    const res = await api().get('/api/fitness/users/me').set(auth(user.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: user.id, username: user.username, allMyRoutines: expect.any(Array) });
    expect(res.body.allMyRoutines.map((routine) => routine.id).sort()).toEqual(
      [publicRoutine.id, privateRoutine.id].sort()
    );
  });

  it('returns a 400 MissingUser without a token', async () => {
    const res = await api().get('/api/fitness/users/me');

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 JsonWebTokenError for a malformed token', async () => {
    const res = await api().get('/api/fitness/users/me').set(auth('not-a-jwt'));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ name: 'JsonWebTokenError', message: 'jwt malformed' });
  });

  it('returns a 400 AuthorizationHeaderError without the Bearer prefix', async () => {
    const user = await createTestUser();

    const res = await api().get('/api/fitness/users/me').set('Authorization', `Token ${user.token}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      name: 'AuthorizationHeaderError',
      message: 'Authorization token must start with Bearer ',
    });
  });
});

describe('GET /api/fitness/users/:username/routines', () => {
  it("equals getPublicRoutinesByUser and leaves out the user's private routine", async () => {
    const { user, publicRoutine, privateRoutine } = await createUserWithRoutines();

    const res = await api().get(`/api/fitness/users/${user.username}/routines`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(await getPublicRoutinesByUser(user));
    expect(res.body.map((routine) => routine.id)).toEqual([publicRoutine.id]);
    expect(res.body.map((routine) => routine.id)).not.toContain(privateRoutine.id);
  });

  it('answers an empty list for a user with only a private routine', async () => {
    const user = await createTestUser();
    await createTestRoutine(user.id, { isPublic: false });

    const res = await api().get(`/api/fitness/users/${user.username}/routines`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
