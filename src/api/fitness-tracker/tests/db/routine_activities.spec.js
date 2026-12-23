const client = require('../../db/client');
const {
  addActivityToRoutine,
  getRoutineActivityById,
  getRoutineActivitiesByRoutine,
  updateRoutineActivity,
  destroyRoutineActivity,
  canEditRoutineActivity,
} = require('../../db');
const { createTestUser, createTestActivity, createTestRoutine, addTestActivity } = require('../helpers');

// A routine owned by a new user, with one activity on it.
async function createRoutineActivity() {
  const user = await createTestUser();
  const routine = await createTestRoutine(user.id);
  const activity = await createTestActivity();
  const routineActivity = await addTestActivity(routine.id, activity.id, { count: 10, duration: 30 });
  return { user, routine, activity, routineActivity };
}

describe('addActivityToRoutine({ routineId, activityId, count, duration })', () => {
  it('returns the new row', async () => {
    const user = await createTestUser();
    const routine = await createTestRoutine(user.id);
    const activity = await createTestActivity();

    const routineActivity = await addActivityToRoutine({
      routineId: routine.id,
      activityId: activity.id,
      count: 12,
      duration: 34,
    });

    expect(routineActivity).toEqual({
      id: expect.any(Number),
      routineId: routine.id,
      activityId: activity.id,
      count: 12,
      duration: 34,
    });
  });

  it('returns undefined for a pair that already exists', async () => {
    const { routine, activity } = await createRoutineActivity();

    expect(
      await addActivityToRoutine({ routineId: routine.id, activityId: activity.id, count: 1, duration: 1 })
    ).toBeUndefined();
  });
});

describe('getRoutineActivityById(id)', () => {
  it('returns the row', async () => {
    const { routineActivity } = await createRoutineActivity();

    expect(await getRoutineActivityById(routineActivity.id)).toEqual(routineActivity);
  });
});

describe('getRoutineActivitiesByRoutine({ id })', () => {
  it("returns that routine's rows and no others", async () => {
    const { routine, routineActivity } = await createRoutineActivity();
    const second = await addTestActivity(routine.id, (await createTestActivity()).id);
    await createRoutineActivity();

    const rows = await getRoutineActivitiesByRoutine(routine);

    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([routineActivity, second]));
  });
});

describe('updateRoutineActivity({ id, ...fields })', () => {
  it('changes count and duration', async () => {
    const { routineActivity } = await createRoutineActivity();

    const updated = await updateRoutineActivity({ id: routineActivity.id, count: 7, duration: 8 });

    expect(updated).toEqual({ ...routineActivity, count: 7, duration: 8 });
    expect(await getRoutineActivityById(routineActivity.id)).toEqual(updated);
  });
});

describe('destroyRoutineActivity(id)', () => {
  it('returns the deleted row and removes it', async () => {
    const { routineActivity } = await createRoutineActivity();

    expect(await destroyRoutineActivity(routineActivity.id)).toEqual(routineActivity);

    const { rows } = await client.query('SELECT * FROM routine_activities WHERE id = $1', [routineActivity.id]);
    expect(rows).toEqual([]);
  });
});

describe('canEditRoutineActivity(routineActivityId, userId)', () => {
  it("is true for the routine's creator", async () => {
    const { user, routineActivity } = await createRoutineActivity();

    expect(await canEditRoutineActivity(routineActivity.id, user.id)).toBe(true);
  });

  it('is false for another user', async () => {
    const { routineActivity } = await createRoutineActivity();
    const other = await createTestUser();

    expect(await canEditRoutineActivity(routineActivity.id, other.id)).toBe(false);
  });
});
