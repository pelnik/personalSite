module.exports = {
  client: require('./client'),
  ...require('./schema'),
  ...require('./listings'),
  ...require('./sync'),
  ...require('./reports'),
  ...require('./votes'),
  ...require('./status'),
  ...require('./seed'),
};
