require('dotenv').config();
const { createPool } = require('../../createPool');

module.exports = createPool('deals', process.env.DEALS_DATABASE_URL);
