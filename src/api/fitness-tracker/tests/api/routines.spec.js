const {
  getRoutineById,
  getRoutineActivitiesByRoutine,
  getAllPublicRoutines,
} = require('../../db');
const {
  api,
  auth,
  unique,
  createTestUser,
  createTestActivity,
  createTestRoutine,
  addTestActivity,
  createUserWithRoutines,
} = require('../helpers');

const missingUser = { name: 'MissingUser', message: 'You must be logged in to perform that action' };
const routineNotExist = { name: 'RoutineNotExist', message: "Routine doesn't exist" };
const notYourRoutineToUpdate = {
  name: 'CannotUpdateAnotherUserRoutine',
  message: 'Updates only allowed for routines you created',
};

// A routine owned by a new user.
async function createOwnedRoutine(options) {
  const owner = await createTestUser();
  const routine = await createTestRoutine(owner.id, options);
  return { owner, routine };
}

describe('GET /api/fitness/routines', () => {
  it('includes the public routine with its activities and leaves out the private one', async () => {
    const { user, publicRoutine, privateRoutine, activities, routineActivities } = await createUserWithRoutines();

    const res = await api().get('/api/fitness/routines');

    expect(res.status).toBe(200);
    const listed = res.body.find((routine) => routine.id === publicRoutine.id);
    expect({
      ...listed,
      activities: [...listed.activities].sort((a, b) => a.routineActivityId - b.routineActivityId),
    }).toEqual({
      ...publicRoutine,
      creatorName: user.username,
      activities: activities.map((activity, i) => ({
        ...activity,
        count: routineActivities[i].count,
        duration: routineActivities[i].duration,
        routineId: publicRoutine.id,
        routineActivityId: routineActivities[i].id,
      })),
    });
    expect(res.body.map((routine) => routine.id)).not.toContain(privateRoutine.id);
  });

  it('lists only public routines, each once, including every routine getAllPublicRoutines returned', async () => {
    const before = await getAllPublicRoutines();

    const res = await api().get('/api/fitness/routines');

    // Other files create routines in parallel, so the response can't be
    // compared with an earlier read as a whole.
    const ids = res.body.map((routine) => routine.id);
    expect(res.status).toBe(200);
    expect(res.body.every((routine) => routine.isPublic)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(before.map((routine) => routine.id)));
  });
});

describe('POST /api/fitness/routines', () => {
  it("sets creatorId to the token's user, even when the body sends another", async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const name = unique('routine');

    const res = await api()
      .post('/api/fitness/routines')
      .set(auth(user.token))
      .send({ creatorId: other.id, isPublic: true, name, goal: 'a goal' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: expect.any(Number), creatorId: user.id, isPublic: true, name, goal: 'a goal' });
    expect(await getRoutineById(res.body.id)).toEqual(res.body);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const res = await api()
      .post('/api/fitness/routines')
      .send({ isPublic: true, name: unique('routine'), goal: 'a goal' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 JsonWebTokenError for a malformed token', async () => {
    const res = await api()
      .post('/api/fitness/routines')
      .set(auth('not-a-jwt'))
      .send({ isPublic: true, name: unique('routine'), goal: 'a goal' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ name: 'JsonWebTokenError', message: 'jwt malformed' });
  });
});

describe('PATCH /api/fitness/routines/:routineId', () => {
  it('lets the creator change isPublic, name and goal', async () => {
    const { owner, routine } = await createOwnedRoutine();
    const name = unique('renamed');

    const res = await api()
      .patch(`/api/fitness/routines/${routine.id}`)
      .set(auth(owner.token))
      .send({ isPublic: false, name, goal: 'new goal' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routine, isPublic: false, name, goal: 'new goal' });
    expect(await getRoutineById(routine.id)).toEqual(res.body);
  });

  it('returns a 400 CannotUpdateAnotherUserRoutine for another user and changes nothing', async () => {
    const { routine } = await createOwnedRoutine();
    const other = await createTestUser();

    const res = await api()
      .patch(`/api/fitness/routines/${routine.id}`)
      .set(auth(other.token))
      .send({ goal: 'taken over' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notYourRoutineToUpdate);
    expect(await getRoutineById(routine.id)).toEqual(routine);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const { routine } = await createOwnedRoutine();

    const res = await api().patch(`/api/fitness/routines/${routine.id}`).send({ goal: 'no token' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 RoutineNotExist for a missing routine', async () => {
    const user = await createTestUser();

    const res = await api().patch('/api/fitness/routines/999999').set(auth(user.token)).send({ goal: 'missing' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineNotExist);
  });
});

describe('DELETE /api/fitness/routines/:routineId', () => {
  it('lets the creator delete the routine and its routine activities, answering with the routine', async () => {
    const { owner, routine } = await createOwnedRoutine();
    await addTestActivity(routine.id, (await createTestActivity()).id);

    const res = await api().delete(`/api/fitness/routines/${routine.id}`).set(auth(owner.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual(routine);
    expect(await getRoutineById(routine.id)).toBeUndefined();
    expect(await getRoutineActivitiesByRoutine(routine)).toEqual([]);
  });

  it('returns a 400 CannotDeleteAnotherUserRoutine for another user and deletes nothing', async () => {
    const { routine } = await createOwnedRoutine();
    const other = await createTestUser();

    const res = await api().delete(`/api/fitness/routines/${routine.id}`).set(auth(other.token));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      name: 'CannotDeleteAnotherUserRoutine',
      message: 'Deleting only allowed for routines you created',
    });
    expect(await getRoutineById(routine.id)).toEqual(routine);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const { routine } = await createOwnedRoutine();

    const res = await api().delete(`/api/fitness/routines/${routine.id}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });

  it('returns a 400 RoutineNotExist for a missing routine', async () => {
    const user = await createTestUser();

    const res = await api().delete('/api/fitness/routines/999999').set(auth(user.token));

    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineNotExist);
  });
});

describe('POST /api/fitness/routines/:routineId/activities', () => {
  it('lets the creator add an activity to their private routine and returns the row', async () => {
    const { owner, routine } = await createOwnedRoutine({ isPublic: false });
    const activity = await createTestActivity();

    const res = await api()
      .post(`/api/fitness/routines/${routine.id}/activities`)
      .set(auth(owner.token))
      .send({ activityId: activity.id, count: 1, duration: 2 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      routineId: routine.id,
      activityId: activity.id,
      count: 1,
      duration: 2,
    });
    expect(await getRoutineActivitiesByRoutine(routine)).toEqual([res.body]);
  });

  it('returns a 400 RoutineActivityAlreadyExists for a pair already on the routine', async () => {
    const { owner, routine } = await createOwnedRoutine();
    const activity = await createTestActivity();
    await addTestActivity(routine.id, activity.id);

    const res = await api()
      .post(`/api/fitness/routines/${routine.id}/activities`)
      .set(auth(owner.token))
      .send({ activityId: activity.id, count: 1, duration: 2 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      name: 'RoutineActivityAlreadyExists',
      message: 'This routine activity already exists',
    });
  });

  it('returns a 400 MissingUser without a token and adds nothing', async () => {
    const { routine } = await createOwnedRoutine({ isPublic: false });
    const activity = await createTestActivity();

    const res = await api()
      .post(`/api/fitness/routines/${routine.id}/activities`)
      .send({ activityId: activity.id, count: 1, duration: 2 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
    expect(await getRoutineActivitiesByRoutine(routine)).toEqual([]);
  });

  it("returns a 400 CannotUpdateAnotherUserRoutine for another user's routine and adds nothing", async () => {
    const { routine } = await createOwnedRoutine({ isPublic: false });
    const other = await createTestUser();
    const activity = await createTestActivity();

    const res = await api()
      .post(`/api/fitness/routines/${routine.id}/activities`)
      .set(auth(other.token))
      .send({ activityId: activity.id, count: 1, duration: 2 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notYourRoutineToUpdate);
    expect(await getRoutineActivitiesByRoutine(routine)).toEqual([]);
  });

  it('returns a 400 RoutineNotExist for a missing routine', async () => {
    const user = await createTestUser();
    const activity = await createTestActivity();

    const res = await api()
      .post('/api/fitness/routines/999999/activities')
      .set(auth(user.token))
      .send({ activityId: activity.id, count: 1, duration: 2 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineNotExist);
  });
});
