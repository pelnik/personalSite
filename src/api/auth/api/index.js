const express = require('express');
const { createAccount, authenticateAccount, changePassword, publicAccount, getPasswordReset, consumePasswordReset } = require('../db');
const { authenticate, requireAccount } = require('../middleware');
const { signToken } = require('../tokens');

const authRouter = express.Router();
authRouter.use(authenticate());

function missingCredentials(req, next) {
  if (!req.body.username || !req.body.password) {
    next({ name: 'MissingCredentialsError', message: 'Please supply both a username and password' });
    return true;
  }
  return false;
}

authRouter.post('/register', async (req, res, next) => {
  if (missingCredentials(req, next)) return;
  if (req.body.password.length < 8) {
    return next({ name: 'PasswordLengthError', message: 'Password has to be at least 8 characters' });
  }
  try {
    const account = await createAccount(req.body);
    if (!account) return next({ name: 'UserExistsError', message: 'A user by that username already exists' });
    return res.send({ token: signToken(account), account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/login', async (req, res, next) => {
  if (missingCredentials(req, next)) return;
  try {
    const account = await authenticateAccount(req.body);
    if (!account) return next({ name: 'IncorrectCredentialsError', message: 'Username or password is incorrect' });
    return res.send({ token: signToken(account), account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/password', requireAccount, async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string' || !newPassword) {
    return next({ name: 'MissingCredentialsError', message: 'Please supply your current and new password' });
  }
  if (newPassword.length < 8) {
    return next({ name: 'PasswordLengthError', message: 'Password has to be at least 8 characters' });
  }
  try {
    const account = await changePassword(req.account.id, currentPassword, newPassword);
    if (!account) return next({ name: 'IncorrectCredentialsError', message: 'Current password is incorrect' });
    return res.send({ token: signToken(account), account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

const invalidResetLink = { name: 'InvalidResetLinkError', message: 'This reset link is invalid or has expired' };

authRouter.post('/reset/check', async (req, res, next) => {
  try {
    const { token } = req.body;
    const reset = typeof token === 'string' && token ? await getPasswordReset(token) : undefined;
    if (!reset) return next(invalidResetLink);
    return res.send(reset);
  } catch (error) {
    return next(error);
  }
});

authRouter.post('/reset', async (req, res, next) => {
  const { token, password } = req.body;
  if (typeof password !== 'string' || !password) {
    return next({ name: 'MissingCredentialsError', message: 'Please supply a new password' });
  }
  if (password.length < 8) {
    return next({ name: 'PasswordLengthError', message: 'Password has to be at least 8 characters' });
  }
  try {
    const account = typeof token === 'string' && token ? await consumePasswordReset(token, password) : undefined;
    if (!account) return next(invalidResetLink);
    console.log(JSON.stringify({ type: 'auth', time: new Date().toISOString(), action: 'password-reset', accountId: account.id }));
    return res.send({ token: signToken(account), account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

authRouter.get('/me', requireAccount, (req, res) => res.send({ account: req.account }));

module.exports = authRouter;
