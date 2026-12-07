const express = require('express');
const usersRouter = express.Router();
const { getPublicRoutinesByUser, getAllRoutinesByUser } = require('../db');
const { requireUser } = require('./utils.js');

// GET /api/users/me
usersRouter.get('/me', requireUser, async (req, res, next) => {
  try {
    const sendUser = req.user;
    const username = req.user.username;

    const allRoutines = await getAllRoutinesByUser({ username });

    sendUser.allMyRoutines = allRoutines;

    res.send(sendUser);
  } catch ({ name, message }) {
    next({
      name,
      message,
    });
  }
});

// GET /api/users/:username/routines
usersRouter.get('/:username/routines', async (req, res, next) => {
  const { username } = req.params;

  try {
    const public_routines = await getPublicRoutinesByUser({ username });

    res.send(public_routines);
  } catch ({ name, message }) {
    next({
      name,
      message,
    });
  }
});

module.exports = usersRouter;
