// Factories for the fitness tests. Every row gets a unique name, so tests
// never depend on the seed data or on each other, and need no cleanup: global
// setup rebuilds the database on every run.
const crypto = require('crypto');
const request = require('supertest');
const app = require('../../../../tests/support/apiApp');
const { createAccount, signToken } = require('../../auth');
const { ensureProfile, createActivity, createRoutine, addActivityToRoutine } = require('../db');

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const unique = (prefix) => `${prefix}-${crypto.randomUUID()}`;

function returned(row, fn) {
  if (!row) throw new Error(`${fn} returned nothing`);
  return row;
}

// A shared account with its fitness profile, as the app creates them on a
// user's first fitness request. Returns the profile ({ id, username }) and a
// signed token for it.
async function createTestUser(prefix = 'user') {
  const account = returned(
    await createAccount({ username: unique(prefix), password: 'password123' }),
    'createAccount'
  );
  const profile = returned(await ensureProfile(account), 'ensureProfile');
  return { ...profile, token: signToken(account) };
}

async function createTestActivity() {
  return returned(
    await createActivity({ name: unique('activity'), description: 'test activity' }),
    'createActivity'
  );
}

async function createTestRoutine(creatorId, { isPublic = true } = {}) {
  return returned(
    await createRoutine({ creatorId, isPublic, name: unique('routine'), goal: 'test goal' }),
    'createRoutine'
  );
}

async function addTestActivity(routineId, activityId, { count = 10, duration = 30 } = {}) {
  return returned(
    await addActivityToRoutine({ routineId, activityId, count, duration }),
    'addActivityToRoutine'
  );
}

// One user with a public routine holding two activities, and a private
// routine holding the first of them.
async function createUserWithRoutines() {
  const user = await createTestUser();
  const publicRoutine = await createTestRoutine(user.id);
  const privateRoutine = await createTestRoutine(user.id, { isPublic: false });
  const activities = [await createTestActivity(), await createTestActivity()];
  const routineActivities = [
    await addTestActivity(publicRoutine.id, activities[0].id, { count: 1, duration: 2 }),
    await addTestActivity(publicRoutine.id, activities[1].id, { count: 3, duration: 4 }),
  ];
  const privateRoutineActivity = await addTestActivity(privateRoutine.id, activities[0].id, {
    count: 5,
    duration: 6,
  });
  return { user, publicRoutine, privateRoutine, activities, routineActivities, privateRoutineActivity };
}

// The tests/api specs still use this. Part 2 of #73 rewrites them on
// createTestUser and removes it.
async function createFakeUserWithToken(prefix) {
  const { token, ...fakeUser } = await createTestUser(prefix);
  return { fakeUser, token };
}

module.exports = {
  api,
  auth,
  unique,
  createTestUser,
  createTestActivity,
  createTestRoutine,
  addTestActivity,
  createUserWithRoutines,
  createFakeUserWithToken,
};
