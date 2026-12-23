// DEALS_SOURCES lists each site a listing can come from and that site's host,
// such as "gsa=www.gsaauctions.gov", separated by commas. It's an environment
// variable so the list of sites stays out of this public repo.
const ENTRY = /^([a-z0-9-]+)=([a-z0-9.-]+)$/;
const MAX_URL_LENGTH = 2000;

function getSources() {
  const entries = (process.env.DEALS_SOURCES || '').split(',').map((entry) => entry.trim()).filter(Boolean);
  return new Map(entries.map((entry) => {
    const match = ENTRY.exec(entry);
    if (!match) throw { name: 'DealsConfigError', message: 'DEALS_SOURCES must look like "name=host,name=host"' };
    return [match[1], match[2]];
  }));
}

// Listing links come from pages strangers write, so only an https link to
// exactly the source's own host is accepted. Returns null for anything else.
function cleanUrl(value, host) {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.host !== host || url.username || url.password) return null;
  return url.href.length <= MAX_URL_LENGTH ? url.href : null;
}

module.exports = { getSources, cleanUrl };
