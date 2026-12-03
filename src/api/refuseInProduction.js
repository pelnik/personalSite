function refuseInProduction(script) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${script} drops or resets data and is for local dev and tests only; refusing to run with NODE_ENV=production`);
  }
}

module.exports = { refuseInProduction };
