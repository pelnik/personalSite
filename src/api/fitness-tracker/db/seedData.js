const { stampMigrations, transaction } = require('../../migrations');
const { createAuthTables, seedAccounts } = require('../../auth');
const { createUser, createActivity, createRoutine, addActivityToRoutine } = require('./index');
const client = require('./client');

// One insert at a time, so ids follow array order on every seed (the
// routine and activity fixtures are paired by their insertion order).
async function createInOrder(items, create) {
  const created = [];
  for (const item of items) {
    created.push(await create(item));
  }
  return created;
}

async function dropTables(db) {
  console.log('Dropping All Tables...');
  try {
    await db.query(`
      DROP TABLE IF EXISTS routine_activities;
      DROP TABLE IF EXISTS activities;
      DROP TABLE IF EXISTS routines;
      DROP TABLE IF EXISTS users;
     `);

    console.log('Finished dropping tables!');
  } catch (error) {
    console.error('Error dropping tables!', error);
    throw error;
  }
}

// Migration 002-shared-accounts uses this schema. Preserve its original DDL
// before changing these definitions for a later seed.
async function createTables(db, ifNotExists = false) {
  console.log('Starting to build tables...');
  const clause = ifNotExists ? 'IF NOT EXISTS ' : '';
  try {
    await db.query(`
      CREATE TABLE ${clause}users (
        id INTEGER PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL
      );
    `);

    await db.query(`
       CREATE TABLE ${clause}activities (
         id SERIAL PRIMARY KEY,
         name VARCHAR(255) UNIQUE NOT NULL,
         description TEXT NOT NULL
       );
     `);

    await db.query(`
       CREATE TABLE ${clause}routines (
         id SERIAL PRIMARY KEY,
         "creatorId" INTEGER REFERENCES users(id),
         "isPublic" BOOLEAN DEFAULT false,
         name VARCHAR(255) UNIQUE NOT NULL,
         goal TEXT NOT NULL
       );
     `);

    await db.query(`
       CREATE TABLE ${clause}routine_activities (
         id SERIAL PRIMARY KEY,
         "routineId" INTEGER REFERENCES routines(id),
         "activityId" INTEGER REFERENCES activities(id),
         duration INTEGER,
         count INTEGER,
         UNIQUE("routineId","activityId")
       );
     `);
    console.log('Finished building table');
  } catch (error) {
    console.error('Error creating tables', error);
    throw error;
  }
}

async function createInitialActivities(db) {
  try {
    console.log('Starting to create activities...');

    const activitiesToCreate = [
      {
        name: 'wide-grip standing barbell curl',
        description: 'Lift that barbell!',
      },
      {
        name: 'Incline Dumbbell Hammer Curl',
        description:
          'Lie down face up on an incline bench and lift thee barbells slowly upward toward chest',
      },
      {
        name: 'bench press',
        description: 'Lift a safe amount, but push yourself!',
      },
      { name: 'Push Ups', description: 'Pretty sure you know what to do!' },
      { name: 'squats', description: 'Heavy lifting.' },
      { name: 'treadmill', description: 'running' },
      { name: 'stairs', description: 'climb those stairs' },
    ];
    return await createInOrder(activitiesToCreate, (activity) => createActivity(activity, db));
  } catch (error) {
    console.error('Error creating activities!');
    throw error;
  }
}

async function createInitialRoutines({ albert, sandra }, db) {
  console.log('starting to create routines...');

  const routinesToCreate = [
    {
      creatorId: sandra.id,
      isPublic: false,
      name: 'Bicep Day',
      goal: 'Work the Back and Biceps.',
    },
    {
      creatorId: albert.id,
      isPublic: true,
      name: 'Chest Day',
      goal: 'To beef up the Chest and Triceps!',
    },
    {
      creatorId: albert.id,
      isPublic: false,
      name: 'Leg Day',
      goal: 'Running, stairs, squats',
    },
    {
      creatorId: sandra.id,
      isPublic: true,
      name: 'Cardio Day',
      goal: 'Running, stairs. Stuff that gets your heart pumping!',
    },
  ];
  return createInOrder(routinesToCreate, (routine) => createRoutine(routine, db));
}

async function createInitialRoutineActivities(routines, activities, db) {
  const [bicepRoutine, chestRoutine, legRoutine, cardioRoutine] = routines;
  const [bicep1, bicep2, chest1, chest2, leg1, leg2, leg3] = activities;
  const routineActivitiesToCreate = [
    {
      routineId: bicepRoutine.id,
      activityId: bicep1.id,
      count: 10,
      duration: 5,
    },
    {
      routineId: bicepRoutine.id,
      activityId: bicep2.id,
      count: 10,
      duration: 8,
    },
    {
      routineId: chestRoutine.id,
      activityId: chest1.id,
      count: 10,
      duration: 8,
    },
    {
      routineId: chestRoutine.id,
      activityId: chest2.id,
      count: 10,
      duration: 7,
    },
    {
      routineId: legRoutine.id,
      activityId: leg1.id,
      count: 10,
      duration: 9,
    },
    {
      routineId: legRoutine.id,
      activityId: leg2.id,
      count: 10,
      duration: 10,
    },
    {
      routineId: legRoutine.id,
      activityId: leg3.id,
      count: 10,
      duration: 7,
    },
    {
      routineId: cardioRoutine.id,
      activityId: leg2.id,
      count: 10,
      duration: 10,
    },
    {
      routineId: cardioRoutine.id,
      activityId: leg3.id,
      count: 10,
      duration: 15,
    },
  ];
  await createInOrder(routineActivitiesToCreate, (entry) => addActivityToRoutine(entry, db));
}

async function seedDemoData(accounts, db) {
  await createInOrder(Object.values(accounts), (account) => createUser(account, db));
  const activities = await createInitialActivities(db);
  const routines = await createInitialRoutines(accounts, db);
  await createInitialRoutineActivities(routines, activities, db);
}

async function buildDemoData(accounts, db = client) {
  await dropTables(db);
  await createTables(db);
  await seedDemoData(accounts, db);
}

async function rebuildDB() {
  await createAuthTables();
  const accounts = await seedAccounts();
  await buildDemoData(accounts);
  await stampMigrations('fitness');
}

async function createTablesIfNotExist(db) {
  await createTables(db, true);
}

async function ensureDbInitialized() {
  try {
    await transaction(client, async (db) => {
      await createTablesIfNotExist(db);
      const { rows: [schema] } = await db.query(`
        SELECT EXISTS (
          SELECT 1 FROM pg_attribute
          WHERE attrelid = 'users'::regclass AND attname = 'password' AND NOT attisdropped
        ) AS legacy
      `);
      if (schema.legacy) {
        console.warn('Run npm run migrate to upgrade the legacy Fitness database.');
        return;
      }
      const { rows: [state] } = await db.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
      if (!state.has_users) {
        await createAuthTables();
        const accounts = await seedAccounts();
        await seedDemoData(accounts, db);
        await stampMigrations('fitness', db);
      }
    });
  } catch (error) {
    console.error('Fitness DB auto-init failed:', error.message);
  }
}

module.exports = { buildDemoData, rebuildDB, ensureDbInitialized };
