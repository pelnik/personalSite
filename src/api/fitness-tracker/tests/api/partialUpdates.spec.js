/**
 * PATCH routes change only the fields the request sends (#71).
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const app = require('../testApp');
const { createFakeUserWithToken } = require('../helpers');
const {
  addActivityToRoutine,
  createActivity,
  createRoutine,
  getActivityById,
  getRoutineActivityById,
  getRoutineById,
} = require('../../db');

async function createOwnedRoutineActivity() {
  const owner = await createFakeUserWithToken('partial-update');
  const routine = await createRoutine({
    creatorId: owner.fakeUser.id,
    isPublic: false,
    name: `routine ${randomUUID()}`,
    goal: 'original goal',
  });
  const activity = await createActivity({
    name: `activity ${randomUUID()}`,
    description: 'original description',
  });
  const routineActivity = await addActivityToRoutine({
    routineId: routine.id,
    activityId: activity.id,
    count: 10,
    duration: 30,
  });
  return { owner, routine, activity, routineActivity };
}

describe('PATCH routes keep the fields a request leaves out', () => {
  it('PATCH /activities/:id with only a description keeps the name', async () => {
    const { owner, activity } = await createOwnedRoutineActivity();

    const res = await request(app)
      .patch(`/api/fitness/activities/${activity.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ description: 'new description' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: activity.id, name: activity.name, description: 'new description' });
    expect(await getActivityById(activity.id)).toEqual(res.body);
  });

  it('PATCH /routines/:id with only a name keeps the goal and visibility', async () => {
    const { owner, routine } = await createOwnedRoutineActivity();
    const name = `renamed ${randomUUID()}`;

    const res = await request(app)
      .patch(`/api/fitness/routines/${routine.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routine, name });
    expect(await getRoutineById(routine.id)).toEqual({ ...routine, name });
  });

  it('PATCH /routines/:id with only isPublic: false keeps the name and goal', async () => {
    const { owner, routine } = await createOwnedRoutineActivity();
    await request(app)
      .patch(`/api/fitness/routines/${routine.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ isPublic: true });

    const res = await request(app)
      .patch(`/api/fitness/routines/${routine.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ isPublic: false });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routine, isPublic: false });
  });

  it('PATCH /routine_activities/:id with only a count keeps the duration', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await request(app)
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ count: 9 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routineActivity, count: 9 });
    expect(await getRoutineActivityById(routineActivity.id)).toEqual({ ...routineActivity, count: 9 });
  });

  it('PATCH /routine_activities/:id with an empty body changes nothing', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await request(app)
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toEqual(routineActivity);
  });

  it('PATCH /routine_activities/:id still writes an explicit null', async () => {
    const { owner, routineActivity } = await createOwnedRoutineActivity();

    const res = await request(app)
      .patch(`/api/fitness/routine_activities/${routineActivity.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ duration: null });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...routineActivity, duration: null });
  });
});
