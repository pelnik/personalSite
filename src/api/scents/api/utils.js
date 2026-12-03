function requireUser(req, res, next) {
  if (!req.user) {
    res.status(401);
    return next({
      name: 'MissingUserError',
      message: 'You must be logged in to perform this action',
    });
  }

  if (!req.user.is_active) {
    return next({
      name: 'ProfileInactive',
      message: 'Your profile is no longer active',
    });
  }

  return next();
}

function requireAdminUser(req, res, next) {
  return requireUser(req, res, () => {
    if (!req.user.is_admin) {
      res.status(401);
      return next({
        name: 'MissingAdminUserError',
        message: 'You must be an Admin to perform this action',
      });
    }

    return next();
  });
}

module.exports = {
  requireUser,
  requireAdminUser,
};
