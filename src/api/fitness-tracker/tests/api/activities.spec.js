const { getActivityById, getPublicRoutinesByActivity } = require('../../db');
const {
  api,
  auth,
  unique,
  createTestUser,
  createTestActivity,
  createTestRoutine,
  addTestActivity,
} = require('../helpers');

const missingUser = { name: 'MissingUser', message: 'You must be logged in to perform that action' };
const activityNotExist = { name: 'ActivityNotExist', message: "Activity doesn't exist" };

describe('GET /api/fitness/activities', () => {
  it('includes a newly created activity', async () => {
    const activity = await createTestActivity();

    const res = await api().get('/api/fitness/activities');

    expect(res.status).toBe(200);
    expect(res.body).toContainEqual(activity);
  });
});

describe('GET /api/fitness/activities/:activityId/routines', () => {
  it('equals getPublicRoutinesByActivity and leaves out the private routine', async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();
    const publicRoutine = await createTestRoutine(user.id);
    const privateRoutine = await createTestRoutine(user.id, { isPublic: false });
    await addTestActivity(publicRoutine.id, activity.id);
    await addTestActivity(privateRoutine.id, activity.id);

    const res = await api().get(`/api/fitness/activities/${activity.id}/routines`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(await getPublicRoutinesByActivity(activity));
    expect(res.body.map((routine) => routine.id)).toEqual([publicRoutine.id]);
  });

  it('returns a 400 ActivityNotExist for a missing activity', async () => {
    const res = await api().get('/api/fitness/activities/999999/routines');

    expect(res.status).toBe(400);
    expect(res.body).toEqual(activityNotExist);
  });
});

describe('POST /api/fitness/activities', () => {
  it('creates an activity', async () => {
    const user = await createTestUser();
    const name = unique('activity');

    const res = await api()
      .post('/api/fitness/activities')
      .set(auth(user.token))
      .send({ name, description: 'new activity' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: expect.any(Number), name, description: 'new activity' });
    expect(await getActivityById(res.body.id)).toEqual(res.body);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const res = await api()
      .post('/api/fitness/activities')
      .send({ name: unique('activity'), description: 'no token' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 ActivityAlreadyExist for a duplicate name', async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();

    const res = await api()
      .post('/api/fitness/activities')
      .set(auth(user.token))
      .send({ name: activity.name, description: 'again' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ name: 'ActivityAlreadyExist', message: 'This activity already exists' });
  });
});

describe('PATCH /api/fitness/activities/:activityId', () => {
  it("lets any logged-in user update an activity's name and description (activities have no owner)", async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();
    const name = unique('renamed');

    const res = await api()
      .patch(`/api/fitness/activities/${activity.id}`)
      .set(auth(user.token))
      .send({ name, description: 'updated' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: activity.id, name, description: 'updated' });
    expect(await getActivityById(activity.id)).toEqual(res.body);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const activity = await createTestActivity();

    const res = await api().patch(`/api/fitness/activities/${activity.id}`).send({ description: 'no token' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 ActivityNotExist for a missing activity', async () => {
    const user = await createTestUser();

    const res = await api()
      .patch('/api/fitness/activities/999999')
      .set(auth(user.token))
      .send({ description: 'missing' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(activityNotExist);
  });

  it('returns a 400 NameAlreadyExist for a name another activity has', async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();
    const other = await createTestActivity();

    const res = await api()
      .patch(`/api/fitness/activities/${activity.id}`)
      .set(auth(user.token))
      .send({ name: other.name });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ name: 'NameAlreadyExist', message: 'Name already exists' });
    expect(await getActivityById(activity.id)).toEqual(activity);
  });

  it('keeps its own name when the request sends it unchanged', async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();

    const res = await api()
      .patch(`/api/fitness/activities/${activity.id}`)
      .set(auth(user.token))
      .send({ name: activity.name, description: 'same name' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...activity, description: 'same name' });
  });
});
