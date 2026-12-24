const stats = require('./stats');

module.exports = {
  client: require('./client'),
  ...require('./schema'),
  ...require('./listings'),
  ...require('./sync'),
  ...require('./reports'),
  ...require('./votes'),
  ...require('./interests'),
  ...require('./status'),
  getStats: stats.getStats,
  getRuns: stats.getRuns,
  ...require('./showcase'),
  ...require('./seed'),
};
