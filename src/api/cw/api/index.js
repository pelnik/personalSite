const express = require('express');
const { authenticate, requireAccount, getAccountByUsername } = require('../../auth');
const {
  ensureProfile, getProfile, updateProfileSettings, createSession,
  getRecentLetterCounts, getSessionSummaries, getLetterHistory, getLessonStarts,
} = require('../db');
const { DEFAULT_SETTINGS, OPTIONS, validateSettings } = require('../lib/settings');
const { KOCH_ORDER, LESSON_COUNT, lessonChars } = require('../lib/koch');
const { baselineWeights } = require('../lib/baseline');
const { practiceWeights } = require('../lib/weights');
const { generateGroup, generatePractice } = require('../lib/generate');
const { checkCopy, normalizeCopy } = require('../lib/check');

const cwRouter = express.Router();
const fail = (name, message) => ({ name, message });
const withoutId = (profile) => Object.fromEntries(Object.entries(profile).filter(([key]) => key !== 'id'));

async function statsFor(profileId, lesson) {
  const [sessions, recentCounts, lessonStarts] = await Promise.all([
    getSessionSummaries(profileId),
    getRecentLetterCounts(profileId),
    getLessonStarts(profileId),
  ]);
  return { sessions, letters: practiceWeights(lesson, recentCounts).letters, lessonStarts };
}

async function showcaseProfile() {
  const username = process.env.CW_SHOWCASE_USERNAME;
  if (!username) return null;

  const account = await getAccountByUsername(username);
  return account ? (await getProfile(account.id)) ?? null : null;
}

// Public reads must not create profiles, even if a visitor sends a token.
cwRouter.get('/showcase', async (req, res, next) => {
  try {
    const profile = await showcaseProfile();
    if (!profile) return res.send({ showcase: null });

    const stats = await statsFor(profile.id, profile.lesson);
    return res.send({ showcase: stats.sessions.length ? { lesson: profile.lesson, ...stats } : null });
  } catch (error) { return next(error); }
});

cwRouter.get('/showcase/letter', async (req, res, next) => {
  try {
    const { char } = req.query;
    if (!KOCH_ORDER.includes(char)) {
      return next(fail('InvalidCwInputError', 'Invalid letter'));
    }

    const profile = await showcaseProfile();
    const points = profile ? await getLetterHistory(profile.id, char) : [];
    return res.send({ char, points });
  } catch (error) { return next(error); }
});

function validGroupCounts(counts, chars) {
  if (!counts || Object.getPrototypeOf(counts) !== Object.prototype) return false;

  let total = 0;
  for (const [char, pair] of Object.entries(counts)) {
    if (!chars.includes(char) || !Array.isArray(pair) || pair.length !== 2) return false;
    const [sent, errors] = pair;
    if (!Number.isInteger(sent) || sent < 1 ||
        !Number.isInteger(errors) || errors < 0 || errors > sent) return false;
    total += sent;
  }
  return total >= 1 && total <= 7;
}

// Feedback group generation is public and stateless, even with a token.
cwRouter.post('/feedback/group', (req, res, next) => {
  const { lesson, groupLength, recent, ...unexpected } = req.body ?? {};
  if (Object.keys(unexpected).length) return next(fail('InvalidCwInputError', 'Invalid feedback field'));

  const error = validateSettings({ ...DEFAULT_SETTINGS, lesson, groupLength });
  if (error) return next(fail('InvalidCwInputError', error));

  const chars = lessonChars(lesson);
  if (!Array.isArray(recent) || recent.length > 100 || !recent.every((counts) => validGroupCounts(counts, chars))) {
    return next(fail('InvalidCwInputError', 'Invalid recent group counts'));
  }

  const { weights, letters } = practiceWeights(lesson, recent);
  const group = generateGroup({ lesson, weights, groupLength });
  return res.send({ group, weights, baseline: baselineWeights(lesson), letters });
});

cwRouter.use(authenticate(ensureProfile));

cwRouter.get('/settings', (req, res) => {
  const settings = req.user ? withoutId(req.user) : DEFAULT_SETTINGS;
  return res.send({ settings, options: OPTIONS });
});
cwRouter.put('/settings', requireAccount, async (req, res, next) => {
  try {
    const settings = { ...withoutId(req.user), ...req.body };
    const error = validateSettings(settings);
    if (error) return next(fail('InvalidCwSettingsError', error));
    const profile = await updateProfileSettings(req.user.id, settings);
    return res.send({ settings: withoutId(profile) });
  } catch (error) { return next(error); }
});
cwRouter.get('/practice', async (req, res, next) => {
  try {
    const names = ['lesson', 'charWpm', 'effWpm', 'minutes', 'groupLength'];
    const unexpected = Object.keys(req.query).some((key) => !names.includes(key));
    const invalid = names.some((key) => {
      const value = req.query[key];
      return typeof value !== 'string' || !/^\d+$/.test(value);
    });
    if (unexpected || invalid) {
      return next(fail('InvalidCwSettingsError', 'Invalid practice settings'));
    }
    const settings = { ...DEFAULT_SETTINGS, ...Object.fromEntries(names.map((key) => [key, Number(req.query[key])])) };
    const error = validateSettings(settings);
    if (error) return next(fail('InvalidCwSettingsError', error));
    const baseline = baselineWeights(settings.lesson);
    const weights = req.user
      ? practiceWeights(settings.lesson, await getRecentLetterCounts(req.user.id)).weights
      : baseline;
    return res.send({
      text: generatePractice({ ...settings, weights }),
      chars: lessonChars(settings.lesson),
      weights,
      baseline,
    });
  } catch (error) { return next(error); }
});
function validPracticeText(sent, typed, chars) {
  if (typeof sent !== 'string' || !sent.length || sent.length > 1600) return false;
  if (typeof typed !== 'string') return false;

  const limit = sent.length + 100;
  if (typed.length > limit || normalizeCopy(typed).length > limit) return false;

  return sent.split(' ').every(
    (group) => group.length > 0 && [...group].every((char) => chars.includes(char))
  );
}

cwRouter.post('/results', async (req, res, next) => {
  try {
    const { sent, typed, complete, ...provided } = req.body;
    if (typeof complete !== 'boolean') {
      return next(fail('InvalidCwInputError', 'Complete must be a boolean'));
    }
    const names = ['lesson', 'charWpm', 'effWpm', 'toneHz', 'groupLength'];
    if (Object.keys(provided).some((key) => !names.includes(key))) return next(fail('InvalidCwInputError', 'Invalid settings field'));
    const settings = { ...provided, minutes: DEFAULT_SETTINGS.minutes, startDelay: DEFAULT_SETTINGS.startDelay };
    const error = validateSettings(settings);
    if (error) return next(fail('InvalidCwInputError', error));
    if (!validPracticeText(sent, typed, lessonChars(settings.lesson))) {
      return next(fail('InvalidCwInputError', 'Invalid practice text'));
    }
    const result = checkCopy(sent, typed);
    if (!req.user || !complete) return res.send({ result, saved: false });
    const session = await createSession(req.user.id, { ...settings, sent, typed, accuracy: result.accuracy, letterCounts: result.letterCounts });
    return res.send({ result, saved: true, session });
  } catch (error) { return next(error); }
});
cwRouter.get('/stats', requireAccount, async (req, res, next) => {
  try {
    const value = req.query.lesson;
    const lesson = value === undefined
      ? req.user.lesson
      : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
    if (!Number.isInteger(lesson) || lesson < 1 || lesson > LESSON_COUNT) {
      return next(fail('InvalidCwSettingsError', 'Invalid lesson'));
    }

    return res.send(await statsFor(req.user.id, lesson));
  } catch (error) { return next(error); }
});

cwRouter.get('/stats/letter', requireAccount, async (req, res, next) => {
  try {
    const { char } = req.query;
    if (!KOCH_ORDER.includes(char)) {
      return next(fail('InvalidCwInputError', 'Invalid letter'));
    }
    return res.send({ char, points: await getLetterHistory(req.user.id, char) });
  } catch (error) { return next(error); }
});

module.exports = cwRouter;
