const { createHash, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { transaction } = require('../../migrations');
const { SESSION_COLUMNS } = require('./accounts');
const client = require('./client');

function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createPasswordReset({ accountId, createdBy }) {
  const token = randomBytes(32).toString('base64url');
  return transaction(client, async (db) => {
    // Wait before taking the statement snapshot so concurrent issuers see
    // and replace the latest link for this account.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('password_resets'), $1)", [accountId]);
    const { rows: [{ expiresAt }] } = await db.query(
      `WITH cleared AS (DELETE FROM password_resets WHERE account_id = $1 AND used_at IS NULL)
       INSERT INTO password_resets (account_id, token_hash, created_by, expires_at)
       VALUES ($1, $2, $3, now() + interval '24 hours')
       RETURNING expires_at AS "expiresAt"`,
      [accountId, hashResetToken(token), createdBy]
    );
    return { token, expiresAt };
  });
}

async function getPasswordReset(token) {
  const { rows: [reset] } = await client.query(
    `SELECT a.username FROM password_resets r JOIN accounts a ON a.id = r.account_id
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now()`,
    [hashResetToken(token)]
  );
  return reset;
}

async function consumePasswordReset(token, password) {
  const hash = await bcrypt.hash(password, 10);
  const { rows: [account] } = await client.query(
    `WITH used AS (
       UPDATE password_resets SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING account_id
     )
     UPDATE accounts SET password = $2, token_version = token_version + 1
     FROM used WHERE accounts.id = used.account_id
     RETURNING ${SESSION_COLUMNS}`,
    [hashResetToken(token), hash]
  );
  return account;
}

module.exports = { hashResetToken, createPasswordReset, getPasswordReset, consumePasswordReset };
