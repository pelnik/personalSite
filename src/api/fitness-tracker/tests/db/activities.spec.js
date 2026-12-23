const client = require('../../db/client');
const {
  getAllActivities,
  createActivity,
  updateActivity,
  getActivityById,
  getActivityByName,
} = require('../../db');
const { unique, createTestActivity } = require('../helpers');

describe('createActivity({ name, description })', () => {
  it('returns { id, name, description }', async () => {
    const name = unique('activity');

    const activity = await createActivity({ name, description: 'Run all the miles' });

    expect(activity).toEqual({ id: expect.any(Number), name, description: 'Run all the miles' });
  });

  it('returns undefined for a duplicate name', async () => {
    const { name } = await createTestActivity();

    expect(await createActivity({ name, description: 'again' })).toBeUndefined();
  });
});

describe('getAllActivities()', () => {
  it('returns every activity, including a new one', async () => {
    const activity = await createTestActivity();
    const countActivities = async () =>
      (await client.query('SELECT COUNT(*)::int AS count FROM activities')).rows[0].count;

    // Other files add activities in parallel (never remove them), so the
    // count can only be pinned between a count before and one after.
    const before = await countActivities();
    const activities = await getAllActivities();
    const after = await countActivities();

    expect(activities.length).toBeGreaterThanOrEqual(before);
    expect(activities.length).toBeLessThanOrEqual(after);
    expect(activities).toContainEqual(activity);
  });
});

describe('getActivityByName(name)', () => {
  it('returns the matching activity', async () => {
    const activity = await createTestActivity();

    expect(await getActivityByName(activity.name)).toEqual(activity);
  });

  it('returns undefined for an unknown name', async () => {
    expect(await getActivityByName(unique('missing'))).toBeUndefined();
  });
});

describe('getActivityById(id)', () => {
  it('returns the matching activity', async () => {
    const activity = await createTestActivity();

    expect(await getActivityById(activity.id)).toEqual(activity);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await getActivityById(999999)).toBeUndefined();
  });
});

describe('updateActivity({ id, ...fields })', () => {
  it('changes only the name', async () => {
    const activity = await createTestActivity();
    const name = unique('renamed');

    const updated = await updateActivity({ id: activity.id, name });

    expect(updated).toEqual({ ...activity, name });
    expect(await getActivityById(activity.id)).toEqual(updated);
  });

  it('changes only the description', async () => {
    const activity = await createTestActivity();

    const updated = await updateActivity({ id: activity.id, description: 'new description' });

    expect(updated).toEqual({ ...activity, description: 'new description' });
    expect(await getActivityById(activity.id)).toEqual(updated);
  });

  it('changes the name and description together', async () => {
    const activity = await createTestActivity();
    const name = unique('renamed');

    const updated = await updateActivity({ id: activity.id, name, description: 'both' });

    expect(updated).toEqual({ id: activity.id, name, description: 'both' });
    expect(await getActivityById(activity.id)).toEqual(updated);
  });
});
