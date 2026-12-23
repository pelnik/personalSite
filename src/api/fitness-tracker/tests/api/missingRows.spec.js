/**
 * Routes answer a named not-found error for a missing row or an id that
 * can't name one, instead of a TypeError or a raw database error (#69).
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const app = require('../testApp');
const { createFakeUserWithToken } = require('../helpers');
const { addActivityToRoutine, createActivity, createRoutine, getRoutineActivityById } = require('../../db');

const routineNotExist = { name: 'RoutineNotExist', message: "Routine doesn't exist" };
const routineActivityNotExist = {
  name: 'RoutineActivityNotExist',
  message: "Routine activity doesn't exist",
};
const activityNotExist = { name: 'ActivityNotExist', message: "Activity doesn't exist" };

// Ids that can't name a row: a missing one, non-numeric, fractional, zero,
// and one past Postgres's integer range.
const badIds = ['999999999', 'abc', '1.5', '0', '2147483648'];

let token;

beforeAll(async () => {
  ({ token } = await createFakeUserWithToken('missing-rows'));
});

function send(method, path, body = {}) {
  return request(app)[method](`/api/fitness${path}`).set('Authorization', `Bearer ${token}`).send(body);
}

describe.each(badIds)('id %s', (id) => {
  it('PATCH /routines/:id returns a 400 RoutineNotExist', async () => {
    const res = await send('patch', `/routines/${id}`, { name: 'renamed' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineNotExist);
  });

  it('DELETE /routines/:id returns a 400 RoutineNotExist', async () => {
    const res = await send('delete', `/routines/${id}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineNotExist);
  });

  it('PATCH /routine_activities/:id returns a 400 RoutineActivityNotExist', async () => {
    const res = await send('patch', `/routine_activities/${id}`, { count: 1 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineActivityNotExist);
  });

  it('DELETE /routine_activities/:id returns a 400 RoutineActivityNotExist', async () => {
    const res = await send('delete', `/routine_activities/${id}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(routineActivityNotExist);
  });

  it('PATCH /activities/:id returns a 400 ActivityNotExist', async () => {
    const res = await send('patch', `/activities/${id}`, { description: 'new' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual(activityNotExist);
  });

  it('GET /activities/:id/routines returns a 400 ActivityNotExist', async () => {
    const res = await request(app).get(`/api/fitness/activities/${id}/routines`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(activityNotExist);
  });
});

it.each(['abc', '2147483648'])('POST /routines/%s/activities returns a 400 RoutineNotExist', async (id) => {
  const res = await send('post', `/routines/${id}/activities`, { activityId: 1, count: 1, duration: 1 });
  expect(res.status).toBe(400);
  expect(res.body).toEqual(routineNotExist);
});

describe("another user's routine activity", () => {
  async function createRoutineActivity() {
    const owner = await createFakeUserWithToken('routine-activity-owner');
    const routine = await createRoutine({
      creatorId: owner.fakeUser.id,
      // Private, so it can't race the GET /routines test that lists public routines.
      isPublic: false,
      name: `routine ${randomUUID()}`,
      goal: 'goal',
    });
    const activity = await createActivity({ name: `activity ${randomUUID()}`, description: 'description' });
    return addActivityToRoutine({ routineId: routine.id, activityId: activity.id, count: 1, duration: 1 });
  }

  const notTheCreator = {
    name: 'NotTheCreator',
    message: 'You cannot update routine activity that you did not create',
  };

  it('PATCH still returns a 400 NotTheCreator and changes nothing', async () => {
    const routineActivity = await createRoutineActivity();

    const res = await send('patch', `/routine_activities/${routineActivity.id}`, { count: 5 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notTheCreator);
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(routineActivity);
  });

  it('DELETE still returns a 400 NotTheCreator and deletes nothing', async () => {
    const routineActivity = await createRoutineActivity();

    const res = await send('delete', `/routine_activities/${routineActivity.id}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual(notTheCreator);
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(routineActivity);
  });
});
