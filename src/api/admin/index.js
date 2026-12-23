const express = require('express');
const { adminDiagnostics } = require('./diagnostics');
const { authenticate, requireAdmin } = require('../auth');
const { listAccounts, getAccountById, createPasswordReset, signOutEverywhere } = require('../auth/db');

const adminRouter = express.Router();
adminRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
adminRouter.use(authenticate(), requireAdmin);

adminRouter.param('id', (req, res, next, value) => {
  const id = Number(value);
  if (!/^\d+$/.test(value) || id < 1) {
    return next({ name: 'InvalidAccountIdError', message: 'Account id must be a positive integer' });
  }
  if (id > 2147483647) return next(accountNotFound);
  req.accountId = id;
  return next();
});

const accountNotFound = { name: 'AccountNotFoundError', message: 'No account with that id' };

function logAdminAction(req, action, accountId) {
  console.log(JSON.stringify({ type: 'admin', time: new Date().toISOString(), adminId: req.account.id, action, accountId }));
}

adminRouter.get('/accounts', async (req, res, next) => {
  try {
    return res.send({ accounts: await listAccounts() });
  } catch (error) {
    return next(error);
  }
});

adminRouter.post('/accounts/:id/reset-link', async (req, res, next) => {
  try {
    const account = await getAccountById(req.accountId);
    if (!account) return next(accountNotFound);
    const reset = await createPasswordReset({ accountId: account.id, createdBy: req.account.id });
    logAdminAction(req, 'reset-link', account.id);
    return res.send({ username: account.username, ...reset });
  } catch (error) {
    return next(error);
  }
});

adminRouter.post('/accounts/:id/sign-out', async (req, res, next) => {
  try {
    const account = await signOutEverywhere(req.accountId);
    if (!account) return next(accountNotFound);
    logAdminAction(req, 'sign-out', account.id);
    return res.send({ account });
  } catch (error) {
    return next(error);
  }
});

adminRouter.get('/diagnostics', adminDiagnostics);

module.exports = adminRouter;
