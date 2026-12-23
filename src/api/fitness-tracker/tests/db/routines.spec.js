const {
  getRoutineById,
  getRoutinesWithoutActivities,
  getAllRoutines,
  getAllPublicRoutines,
  getAllRoutinesByUser,
  getPublicRoutinesByUser,
  getPublicRoutinesByActivity,
  getRoutineActivitiesByRoutine,
  createRoutine,
  updateRoutine,
  destroyRoutine,
} = require('../../db');
const {
  unique,
  createTestUser,
  createTestActivity,
  createTestRoutine,
  addTestActivity,
  createUserWithRoutines,
} = require('../helpers');

// An activity as the routine-listing functions attach it to a routine.
const listedActivity = (activity, routineActivity) => ({
  ...activity,
  count: routineActivity.count,
  duration: routineActivity.duration,
  routineId: routineActivity.routineId,
  routineActivityId: routineActivity.id,
});

// The activities come back in no particular order.
const sortActivities = (routine) => ({
  ...routine,
  activities: [...routine.activities].sort((a, b) => a.routineActivityId - b.routineActivityId),
});

// For tests that change data: a routine under a new user, so the fixture
// user's routine lists stay exactly as the fixture made them.
async function createOwnRoutine() {
  const user = await createTestUser();
  return createTestRoutine(user.id);
}

// Read-only: tests that change data create their own rows.
let fixture;
let expectedPublic;
let expectedPrivate;

beforeAll(async () => {
  fixture = await createUserWithRoutines();
  const { user, publicRoutine, privateRoutine, activities, routineActivities } = fixture;
  expectedPublic = {
    ...publicRoutine,
    creatorName: user.username,
    activities: [
      listedActivity(activities[0], routineActivities[0]),
      listedActivity(activities[1], routineActivities[1]),
    ],
  };
  expectedPrivate = {
    ...privateRoutine,
    creatorName: user.username,
    activities: [listedActivity(activities[0], fixture.privateRoutineActivity)],
  };
});

describe.each([
  {
    fn: 'getAllRoutines',
    list: () => getAllRoutines(),
    expected: () => [expectedPublic, expectedPrivate],
  },
  {
    fn: 'getAllPublicRoutines',
    list: () => getAllPublicRoutines(),
    expected: () => [expectedPublic],
  },
  {
    fn: 'getAllRoutinesByUser',
    list: () => getAllRoutinesByUser(fixture.user),
    expected: () => [expectedPublic, expectedPrivate],
  },
  {
    fn: 'getPublicRoutinesByUser',
    list: () => getPublicRoutinesByUser(fixture.user),
    expected: () => [expectedPublic],
  },
  {
    // The first activity is on both routines: only the public one is listed.
    fn: 'getPublicRoutinesByActivity',
    list: () => getPublicRoutinesByActivity(fixture.activities[0]),
    expected: () => [expectedPublic],
  },
])('$fn', ({ list, expected }) => {
  it('includes exactly the expected fixture routines, with creatorName and activities', async () => {
    const fixtureIds = [fixture.publicRoutine.id, fixture.privateRoutine.id];

    const routines = await list();
    const fromFixture = routines.filter((routine) => fixtureIds.includes(routine.id));

    expect(fromFixture.map(sortActivities)).toEqual(expected());
  });

  it('lists each routine once', async () => {
    const ids = (await list()).map((routine) => routine.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('getAllRoutinesByUser', () => {
  it("leaves out another user's routine", async () => {
    const other = await createTestUser();
    const otherRoutine = await createTestRoutine(other.id);

    const routines = await getAllRoutinesByUser(fixture.user);

    expect(routines.map((routine) => routine.id)).not.toContain(otherRoutine.id);
    expect(routines.every((routine) => routine.creatorId === fixture.user.id)).toBe(true);
  });
});

describe('getPublicRoutinesByUser', () => {
  it('returns only the public routine for its own user', async () => {
    const routines = await getPublicRoutinesByUser(fixture.user);

    expect(routines.map(sortActivities)).toEqual([expectedPublic]);
  });
});

describe('getRoutinesWithoutActivities()', () => {
  it('includes the public and private routines, without activities', async () => {
    const routines = await getRoutinesWithoutActivities();

    expect(routines).toContainEqual(fixture.publicRoutine);
    expect(routines).toContainEqual(fixture.privateRoutine);
    expect(routines.some((routine) => 'activities' in routine)).toBe(false);
  });
});

describe('getRoutineById(id)', () => {
  it('returns the routine', async () => {
    expect(await getRoutineById(fixture.publicRoutine.id)).toEqual(fixture.publicRoutine);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await getRoutineById(999999)).toBeUndefined();
  });
});

describe('createRoutine({ creatorId, isPublic, name, goal })', () => {
  it('returns the new routine', async () => {
    const user = await createTestUser();
    const name = unique('routine');

    const routine = await createRoutine({ creatorId: user.id, isPublic: true, name, goal: 'a goal' });

    expect(routine).toEqual({ id: expect.any(Number), creatorId: user.id, isPublic: true, name, goal: 'a goal' });
  });

  it('returns undefined for a duplicate name', async () => {
    const routine = await createOwnRoutine();

    expect(
      await createRoutine({ creatorId: routine.creatorId, isPublic: true, name: routine.name, goal: 'again' })
    ).toBeUndefined();
  });
});

describe('updateRoutine({ id, ...fields })', () => {
  it('changes isPublic, name and goal', async () => {
    const routine = await createOwnRoutine();
    const name = unique('renamed');

    const updated = await updateRoutine({ id: routine.id, isPublic: false, name, goal: 'new goal' });

    expect(updated).toEqual({ ...routine, isPublic: false, name, goal: 'new goal' });
    expect(await getRoutineById(routine.id)).toEqual(updated);
  });

  it('leaves out fields unchanged', async () => {
    const routine = await createOwnRoutine();

    const updated = await updateRoutine({ id: routine.id, goal: 'only the goal' });

    expect(updated).toEqual({ ...routine, goal: 'only the goal' });
  });
});

describe('destroyRoutine(id)', () => {
  it('removes the routine and its routine activities', async () => {
    const routine = await createOwnRoutine();
    const activity = await createTestActivity();
    await addTestActivity(routine.id, activity.id);

    await destroyRoutine(routine.id);

    expect(await getRoutineById(routine.id)).toBeUndefined();
    expect(await getRoutineActivitiesByRoutine(routine)).toEqual([]);
  });
});
