require('dotenv').config();
const { createPool } = require('../../createPool');

// Postgres would compile the larger queries first (JIT), which takes longer
// than running them.
module.exports = createPool('deals', process.env.DEALS_DATABASE_URL, '-c jit=off');
