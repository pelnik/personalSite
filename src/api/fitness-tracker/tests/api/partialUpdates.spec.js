// PATCH routes change only the fields the request sends (#71).
const { getActivityById, getRoutineActivityById, getRoutineById } = require('../../db');
const { api, auth, unique, createTestUser, createTestActivity, createTestRoutine, addTestActivity } = require('../helpers');

async function createOwnedRoutineActivity() {
  const owner = await createTestUser();
  // Private, so it can't race tests that list public routines.
  const routine = await createTestRoutine(owner.id, { isPublic: false });
  const activity = await createTestActivity();
  const routineActivity = await addTestActivity(routine.id, activity.id, { count: 10, duration: 30 });
  return { owner, routine, activity, routineActivity };
}

describe('PATCH routes keep the fields a request leaves out', () => {
  it('PATCH /activities/:id with only a description keeps the name', async () => {
    const { owner, activity } = await createOwnedRoutineActivity();

    const res = await api()
      .patch(`/api/fitness/activities/${activity.id}`)
      .set(auth(owner.token))
      .send({ description: 'new description' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: activity.id, name: activity.name, description: 'new description' });
    expect(await getActivityById(activity.id)).toEqual(res.body);
  });

  it('PATCH /routines/:id with only a name keeps the goal and visibility', async () => {
    const { owner, routine } = await createOwnedRoutineActivity();
    const name = unique('renamed');

    const res = await api()
      .patch(`/api/fitness/routines/${routine.id}`)
      .set(auth(owner.token))
      .send({ name });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routine, name });
    expect(await getRoutineById(routine.id)).toEqual({ ...routine, name });
  });

  it('PATCH /routines/:id with only isPublic: false keeps the name and goal', async () => {
    const { owner, routine } = await createOwnedRoutineActivity();
    await api()
      .patch(`/api/fitness/routines/${routine.id}`)
      .set(auth(owner.token))
      .send({ isPublic: true });

    const res = await api()
      .patch(`/api/fitness/routines/${routine.id}`)
      .set(auth(owner.token))
      .send({ isPublic: false });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routine, isPublic: false });
  });

  it('PATCH /routine_activities/:id with only a count keeps the duration', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await api()
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set(auth(owner.token))
      .send({ count: 9 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routineActivity, count: 9 });
    expect(await getRoutineActivityById(routineActivity.id)).toEqual({ ...routineActivity, count: 9 });
  });

  it('PATCH /routine_activities/:id with an empty body changes nothing', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await api()
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set(auth(owner.token))
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toEqual(routineActivity);
  });

  it('PATCH /routine_activities/:id still writes an explicit null', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await api()
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set(auth(owner.token))
      .send({ duration: null });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routineActivity, duration: null });
  });
});
