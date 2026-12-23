// All weights are percentages of the original portfolio. Never rescale a partial file.
const clean = value => Math.round(value * 1e10) / 1e10;

// A positive position in a filing can be below the usual rounding precision.
// Retain it so a shared security never moves to a one-fund-only bucket.
const positionWeight = value => clean(value) || value;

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
    covered: positionWeight(covered), cash: clean(cash), unidentified: clean(unidentified),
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
    shared.push({ id, left: positionWeight(weight), right: positionWeight(other), common: positionWeight(common) });
  }
  shared.sort((x, y) => y.common - x.common || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return { date: a.date, overlap: positionWeight(overlap), left: a.stats, right: b.stats, shared };
}

/** Keep unique positions and the excluded slice when sizing a two-fund portfolio. */
export function portfolioExposure(left, right, shareA = 50, amount = 10000) {
  if (!Number.isFinite(shareA) || shareA < 0 || shareA > 100 ||
      !Number.isFinite(amount) || amount < 0 || amount > 1e12) {
    throw new RangeError('Use a split from 0 to 100 and an amount from 0 to 1 trillion.');
  }
  const base = compareHoldings(left, right);
  const a = snapshot(left), b = snapshot(right);
  const mix = (x, y) => positionWeight((shareA * x + (100 - shareA) * y) / 100);
  const positions = Array.from(new Set([...a.weights.keys(), ...b.weights.keys()]), id => {
    const x = positionWeight(a.weights.get(id) ?? 0), y = positionWeight(b.weights.get(id) ?? 0);
    const weight = mix(x, y);
    return { id, left: x, right: y, common: Math.min(x, y), weight, amount: amount * weight / 100 };
  }).sort((x, y) => y.weight - x.weight || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const weightOf = rows => positionWeight(rows.reduce((sum, r) => sum + r.weight, 0));
  return { ...base, positions, shareA, amount, topTen: weightOf(positions.slice(0, 10)),
    sharedWeight: weightOf(positions.filter(r => r.common > 0)),
    onlyLeft: weightOf(positions.filter(r => !r.right)),
    onlyRight: weightOf(positions.filter(r => !r.left)),
    excluded: clean(100 - mix(base.left.covered, base.right.covered)) };
}

/** Extract a comparable pair from one dated catalog. ID zero means unidentifiable. */
export function fundSnapshot(catalog, ticker) {
  const fund = Object.hasOwn(catalog.funds, ticker) && catalog.funds[ticker];
  if (!fund) throw new RangeError('Choose a fund from this catalog.');
  return { date: catalog.date, holdings: fund.holdings.map(([key, weight]) => ({
    id: key && catalog.labels[key] ? String(key) : null, weight,
  })) };
}

function columns(line, sep) {
  const result = [];
  let part = '', quoted = false, closed = false;
  for (let i = 0; i < line.length; ++i) {
    const c = line[i];
    if (c === '"' && quoted && line[i+1] === '"') { part += '"'; i++; }
    else if (c === '"' && quoted) { quoted = false; closed = true; }
    else if (c === '"' && !part.trim() && !closed) { quoted = true; }
    else if (c === sep && !quoted) { result.push(part.trim()); part = ''; closed = false; }
    else if ((!quoted && c === '"') || (closed && c.trim())) throw Error('Check quotes and separators.');
    else part += c;
  }
  if (quoted) throw Error('Check quotes and separators.');
  return [...result, part.trim()];
}

/** One record per line. Header-driven columns, explicit percentage points, no unit guessing. */
export function readHoldings(text, date) {
  if (typeof text !== 'string' || text.length > 512000) throw Error('Use up to 512 KB.');
  const lines = text.trim().split(/\r\n?|\n/);
  if (lines.length < 2 || lines.length > 5001) throw Error('Use a header and 1 to 5,000 positions.');
  const sep = lines[0].includes('\t') ? '\t' : ',';
  const head = columns(lines.shift(), sep).map(v => v.toLowerCase().replace(/\s+/g, ' '));
  const ids = head.filter(v => ['id','isin','ticker','symbol','cusip'].includes(v));
  const weights = head.filter(v => ['weight','weight (%)','weight %','% weight','% of net assets','portfolio weight','% of fund'].includes(v));
  if (ids.length !== 1 || weights.length !== 1) throw Error('Use one ID, ticker, symbol, ISIN or CUSIP column and one weight column.');
  const holdings = lines.map((line, i) => {
    const cells = columns(line, sep), id = cells[head.indexOf(ids[0])], raw = cells[head.indexOf(weights[0])];
    if (cells.length !== head.length || (id && !/^[a-zA-Z0-9][a-zA-Z0-9./: _-]{0,63}$/.test(id)) ||
      !/^(?:\d+(?:\.\d+)?|\.\d+)%?$/.test(raw) || parseFloat(raw) > 100) {
      throw Error('Check the identifier and percentage on line ' + (i + 2) + '.');
    }
    return { id, weight: parseFloat(raw), cash: id === 'CASH' };
  });
  const result = { date, holdings, identifier: ids[0] === 'symbol' ? 'ticker' : ids[0] };
  snapshot(result);
  return result;
}
