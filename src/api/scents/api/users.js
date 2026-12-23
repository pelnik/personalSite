const express = require("express");
const {
  getUserById,
  getAllUsers,
  updateUser,
  getUserByEmail,
} = require("../db");
const { requireUser, requireAdminUser } = require("./utils.js");
const usersRouter = express.Router();

// GET /api/users/me * get single user info
usersRouter.get("/me", requireUser, async (req, res, next) => {
  try {
    res.send({ success: true, message: "users data", user: req.user });
  } catch (error) {
    console.log(error);
    next(error);
  }
});

// GET /api/users ** get all users
usersRouter.get("/", requireAdminUser, async (req, res, next) => {
  try {
    const users = await getAllUsers();

    res.send({
      success: true,
      users: users,
    });
  } catch ({ name, message }) {
    next({ name, message });
  }
});

// PATCH /api/users/:userId * update user info
usersRouter.patch("/:userId", requireUser, async (req, res, next) => {
  const { userId } = req.params;
  const { email } = req.body;

  const updateFields = {};

  if (Object.hasOwn(req.body, "username")) {
    return next({
      name: "UsernameChangeError",
      message: "Usernames can't be changed",
    });
  }
  if (email) {
    updateFields.email = email;
  }

  try {
    const _email = await getUserByEmail(email);
    const _userId = await getUserById(userId);

    if (_email) {
      res.status(401);
      next({
        message: "A user with this email already exist",
        name: "EmailAlreadyExist",
      });
    } else {
      if (_userId.id === req.user.id) {
        const updatedUser = await updateUser({
          id: userId,
          ...updateFields,
        });
        res.send(updatedUser);
      } else if (_userId.id !== req.user.id) {
        res.status(403);
        next({
          message: "You cannot edit another users information",
          name: "UnauthorizedUserError",
        });
      }
    }
  } catch ({ name, message }) {
    next({ name, message });
  }
});

// PATCH /api/users/admin/:userId  ** update admin status/active status
usersRouter.patch(
  "/admin/:userId",
  requireAdminUser,
  async (req, res, next) => {
    const { userId } = req.params;
    const { is_active, is_admin } = req.body;

    const updateFields = {};

    if (is_active === true || is_active === false) {
      updateFields.is_active = is_active;
    }
    if (is_admin === true || is_admin === false) {
      updateFields.is_admin = is_admin;
    }

    try {
      const updatedUser = await updateUser({
        id: userId,
        ...updateFields,
      });
      res.send(updatedUser);
    } catch ({ name, message }) {
      next({ name, message });
    }
  }
);

module.exports = usersRouter;
