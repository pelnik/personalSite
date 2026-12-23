module.exports = {
  client: require('./client'),
  ...require('./schema'),
  ...require('./accounts'),
  ...require('./passwordResets'),
  ...require('./seedAccounts'),
  ...require('./seed'),
};
