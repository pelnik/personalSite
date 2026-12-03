const express = require("express");
const {
  createUser,
  getUserById,
  getAllUsers,
  ensureProfile,
  updateUser,
  getUserByEmail,
} = require("../db");
const { createAccount, authenticateAccount, signToken } = require("../../auth");
const { requireUser, requireAdminUser } = require("./utils.js");
const usersRouter = express.Router();
const EMAIL_EXISTS_ERROR = {
  name: "EmailExistsError",
  message: "A user by that email already exists",
};

// POST /api/users/register
usersRouter.post("/register", async (req, res, next) => {
  const { username, password, name, email } = req.body;

  if (typeof username !== "string" || !username || typeof password !== "string" || !password) {
    return next({
      name: "MissingCredentialsError",
      message: "Please supply both a username and password",
    });
  }
  if (typeof name !== "string" || !name || name.length > 255 ||
      typeof email !== "string" || !email || email.length > 255) {
    return next({
      name: "MissingProfileFieldsError",
      message: "Please supply a name and email of up to 255 characters",
    });
  }
  if (password.length < 8) {
    return next({
      name: "PasswordLengthError",
      message: "Password has to be at least 8 characters",
    });
  }

  try {
    if (await getUserByEmail(email)) {
      return next(EMAIL_EXISTS_ERROR);
    }

    const account = await createAccount({ username, password });
    if (!account) {
      return next({
        name: "UserExistsError",
        message: "A user by that username already exists",
      });
    }
    const profile = await createUser({ id: account.id, username, name, email });
    if (!profile) await updateUser({ id: account.id, name, email });

    res.send({
      success: true,
      message: "thank you for signing up",
      token: signToken(account),
    });
  } catch (error) {
    if (error.code === "23505" && error.constraint === "users_email_key") {
      return next(EMAIL_EXISTS_ERROR);
    }
    const { name, message } = error;
    return next({ name, message });
  }
});

// POST /api/users/login
usersRouter.post("/login", async (req, res, next) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return next({
      name: "MissingCredentialsError",
      message: "Please supply both a username and password",
    });
  }

  try {
    const account = await authenticateAccount({ username, password });
    if (!account) {
      return next({
        name: "IncorrectCredentialsError",
        message: "Username or password is incorrect",
      });
    }

    const user = await ensureProfile(account);
    if (!user.is_active) {
      return next({
        name: "ProfileInactive",
        message: "Your profile is no longer active",
      });
    }

    res.send({
      success: true,
      message: "you're logged in!",
      token: signToken(account),
      user,
    });
  } catch ({ name, message }) {
    next({ name, message });
  }
});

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
