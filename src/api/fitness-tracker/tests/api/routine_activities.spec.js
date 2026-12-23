const { getRoutineActivityById } = require('../../db');
const { api, auth, createTestUser, createTestActivity, createTestRoutine, addTestActivity } = require('../helpers');

const missingUser = { name: 'MissingUser', message: 'You must be logged in to perform that action' };
const notTheCreator = {
  name: 'NotTheCreator',
  message: 'You cannot update routine activity that you did not create',
};

// A routine owned by a new user, with one activity on it.
async function createRoutineActivity() {
  const owner = await createTestUser();
  const routine = await createTestRoutine(owner.id);
  const activity = await createTestActivity();
  const routineActivity = await addTestActivity(routine.id, activity.id, { count: 10, duration: 30 });
  return { owner, routineActivity };
}

describe('PATCH /api/fitness/routine_activities/:routineActivityId', () => {
  it('lets the creator update count and duration', async () => {
    const { owner, routineActivity } = await createRoutineActivity();

    const res = await api()
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set(auth(owner.token))
      .send({ count: 7, duration: 8 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routineActivity, count: 7, duration: 8 });
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(res.body);
  });

  it('returns a 400 NotTheCreator for another user and changes nothing', async () => {
    const { routineActivity } = await createRoutineActivity();
    const other = await createTestUser();

    const res = await api()
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set(auth(other.token))
      .send({ count: 7 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notTheCreator);
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(routineActivity);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const { routineActivity } = await createRoutineActivity();

    const res = await api().patch(`/api/fitness/routine_activities/${routineActivity.id}`).send({ count: 7 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });
});

describe('DELETE /api/fitness/routine_activities/:routineActivityId', () => {
  it('lets the creator delete the row, answering with it', async () => {
    const { owner, routineActivity } = await createRoutineActivity();

    const res = await api().delete(`/api/fitness/routine_activities/${routineActivity.id}`).set(auth(owner.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual(routineActivity);
    expect(await getRoutineActivityById(routineActivity.id)).toBeUndefined();
  });

  it('returns a 400 NotTheCreator for another user and deletes nothing', async () => {
    const { routineActivity } = await createRoutineActivity();
    const other = await createTestUser();

    const res = await api().delete(`/api/fitness/routine_activities/${routineActivity.id}`).set(auth(other.token));

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notTheCreator);
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(routineActivity);
  });

  it('returns a 400 MissingUser without a token', async () => {
    const { routineActivity } = await createRoutineActivity();

    const res = await api().delete(`/api/fitness/routine_activities/${routineActivity.id}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual(missingUser);
  });
});
