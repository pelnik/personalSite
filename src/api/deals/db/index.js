module.exports = {
  client: require('./client'),
  ...require('./schema'),
  ...require('./listings'),
  ...require('./sync'),
  ...require('./reports'),
  ...require('./votes'),
  ...require('./interests'),
  ...require('./status'),
  ...require('./seed'),
};
