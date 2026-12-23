const fail = (name, message) => ({ name, message });
const invalid = (message) => fail('InvalidDealsInputError', message);

module.exports = { fail, invalid };
