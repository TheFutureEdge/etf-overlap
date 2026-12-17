// All weights are percentages of the original portfolio. Never rescale a partial file.
const clean = value => Math.round(value * 1e10) / 1e10;

function snapshot(data) {
  const { date, holdings } = data ?? {};
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new TypeError('Supply a real calendar date in YYYY-MM-DD format.');
  }
  if (!Array.isArray(holdings) || !holdings.length) throw new TypeError('Supply a nonempty holdings array.');
  let total = 0, cash = 0, unidentified = 0, duplicates = 0, covered = 0;
  const weights = new Map();
  for (const row of holdings) {
    const { id, weight, cash: isCash = false } = row ?? {};
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
      throw new RangeError('Each weight must be a number from 0 to 100.');
    }
    if (typeof isCash !== 'boolean' || (id != null && typeof id !== 'string')) {
      throw new TypeError('Use a boolean cash flag and a string or null identifier.');
    }
    total += weight;
    if (isCash) { cash += weight; continue; }
    const key = id?.trim();
    if (!key) { unidentified += weight; continue; }
    if (weight === 0) continue;
    if (weights.has(key)) duplicates++;
    weights.set(key, (weights.get(key) ?? 0) + weight);
    covered += weight;
  }
  if (clean(total) > 100) throw new RangeError('Total portfolio weight exceeds 100%. Check units and duplicates.');
  const stats = {
    covered: clean(covered), cash: clean(cash), unidentified: clean(unidentified),
    unreported: Math.max(0, clean(100 - total)), duplicates, securities: weights.size,
  };
  return { date, weights, stats };
}

/** Sum minimum weights of matching securities, as a percentage of each whole portfolio. */
export function compareHoldings(left, right) {
  const a = snapshot(left);
  const b = snapshot(right);
  if (a.date !== b.date) throw new RangeError('The two holdings dates must match.');
  const shared = [];
  let overlap = 0;
  for (const [id, weight] of a.weights) {
    const other = b.weights.get(id);
    if (other === undefined) continue;
    const common = Math.min(weight, other);
    overlap += common;
    shared.push({ id, left: clean(weight), right: clean(other), common: clean(common) });
  }
  shared.sort((x, y) => y.common - x.common || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return { date: a.date, overlap: clean(overlap), left: a.stats, right: b.stats, shared };
}
