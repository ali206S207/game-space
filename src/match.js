'use strict';

const simplify = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Pick a search result only when its name clearly matches, to avoid wrong covers. */
function bestMatch(name, results) {
  const needle = simplify(name);
  if (!needle) return null;
  const exact = results.find((r) => simplify(r.name) === needle);
  if (exact) return exact;
  if (needle.length < 6) return null;
  return results.find((r) => simplify(r.name).startsWith(needle)) || null;
}

module.exports = { bestMatch };
