const crypto = require('crypto');

// For endpoints called by scripts instead of logged-in people. Disabled (404)
// unless the environment variable is set, and requires that token.
function requireToken(envVar, message) {
  return (req, res, next) => {
    const token = process.env[envVar];
    if (!token) {
      return res.status(404).send({ name: 'InvalidAPIPath', message: 'API path sent is invalid' });
    }

    const expected = Buffer.from(`Bearer ${token}`);
    const given = Buffer.from(req.header('Authorization') || '');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return res.status(401).send({ name: 'Unauthorized', message });
    }

    return next();
  };
}

module.exports = { requireToken };
