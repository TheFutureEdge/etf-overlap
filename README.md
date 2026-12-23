# ETF Overlap

[Use the ETF overlap tool on iPulse AI](https://ipulseai.com/tools/etf-overlap-tool)

Compare two holdings files as of the same date. Find the weight they share,
the securities behind the result and how much of each fund you can identify.
Works in a browser or Node.js with no runtime dependencies. The bundled historical comparison uses public SEC holdings.

Version 1.2.0 adds SPY to the June 30, 2026 comparison. The SEC lists no
series name for this trust. The extractor verifies registrant CIK 0000884394
and [the dated filing](https://www.sec.gov/Archives/edgar/data/884394/000141036826089410/0001410368-26-089410-index.html).
The calculation preserves positive weights below the display precision. Even
a very small position can establish a match with a larger position in the
other fund. This matters when grouping the full value in shared securities.

## Compare a portfolio

The [SEC N-PORT Q3 2026 archive](https://www.sec.gov/files/dera/data/form-n-port-data-sets/2026q3_nport.zip)
contains the June 30, 2026 reports. Run `python3 extract.py 2026q3_nport.zip`
to rebuild `funds.json`. Each record includes the filing accession. We select
positive long common equity positions (EC) as a percentage of net assets.
Vanguard share classes use their underlying portfolios. Match by exact ISIN
or an unambiguous identifier crosswalk within these reports, retaining separate
share classes. A missing match key is excluded. Integer keys work only within
one snapshot. Unreported weight includes assets outside this selection. The
figures are historical and do not account for subsequent trades or rebalances.

```js
import { fundSnapshot, portfolioExposure } from './index.js';
import catalog from './funds.json' with { type: 'json' };
const result = portfolioExposure(fundSnapshot(catalog, 'VOO'),
  fundSnapshot(catalog, 'QQQ'), 50, 10000);
console.log(result.overlap.toFixed(2), result.shared.length); // 54.51, 88
console.log(result.topTen.toFixed(2)); // 40.36% of the combined investment
```

`portfolioExposure(left, right, shareA, amount)` includes unique holdings,
portfolio weights, dollar exposure, the top ten and the excluded slice. Fund
overlap stays fixed as the split changes. `readHoldings(text, date)` accepts
CSV or tab-separated text, including quoted fields, one row per line. Use one
ID column (id, ticker, symbol, ISIN or CUSIP) and one weight in percentage
points. CASH is reserved for cash. Use consistent identifiers in both files.
A decimal 0.5 means 0.5%. Mixed systems or ticker reuse can obscure matches.

## Try the calculator

Download the [release](https://github.com/TheFutureEdge/etf-overlap/releases/tag/v1.1.0)
or clone this project. From the project directory run
`python3 -m http.server 8000 --bind 127.0.0.1` and open
[the local demo](http://127.0.0.1:8000/demo.html). Edit the examples or open
your own JSON files up to 2 MB each. The demo computes in your tab without
submitting files, sending analytics or saving a portfolio to local storage.
Use holdings you have the right to analyze. Keep personal information out.

## Use the library

```sh
npm install https://github.com/TheFutureEdge/etf-overlap/releases/download/v1.1.0/thefutureedge-etf-overlap-1.1.0.tgz
```

```js
import { compareHoldings } from '@thefutureedge/etf-overlap';

const date = '2025-12-31';
const result = compareHoldings(
  { date, holdings: [
    { id: 'A', weight: 30 }, { id: 'A', weight: 10 },
    { id: 'B', weight: 40 }, { cash: true, weight: 10 },
    { id: null, weight: 5 },
  ] },
  { date, holdings: [
    { id: 'A', weight: 50 }, { id: 'B', weight: 15 },
    { id: 'C', weight: 35 },
  ] },
);
console.log(result.overlap); // 55
console.log(result.left.covered); // 80
console.log(result.shared); // A contributes 40 points and B contributes 15.
```

## Method and data contract

- Supply two nonempty, long-only snapshots with matching ISO calendar dates.
  Use percentages of the **whole fund**, from 0 to 100. For 3% enter 3.
  Reject negative, nonnumeric, nonfinite or excessive weights. Resolve rounding
  errors at source if the total exceeds 100%. Outputs round to ten decimal
  places to absorb floating-point noise. The demo displays up to six.
- Match consistent security IDs exactly after trimming surrounding whitespace.
  Use the same namespace and share class. Raw ticker symbols may collide.
  Every positive additional line with an existing ID increments `duplicates`.
  We add those weights before computing overlap. Remove accidental duplicate
  records before analysis.
- For each ID take the smaller of the two aggregate weights, using zero for
  missing IDs. Add these minima. Here A contributes min(30 + 10, 50) = 40
  and B contributes min(40, 15) = 15. The output lists positive matches
  by descending contribution, with ID as the tiebreaker.
- Each side reports covered security weight, explicit cash, blank or missing
  IDs and the unreported balance to 100%. Mark cash with `cash: true`
  even if a row carries an ID. No category is inferred from a name. The
  example excludes 10% cash, 5% unidentified and 5% unreported on the left.
  The result is never rescaled against just the covered slice.
- Zero overlap may reflect missing data. For accurate coverage, check date,
  identifiers, allocation units and the source's treatment of derivatives.
  No issuer consolidation, nested fund look-through, leverage adjustment,
  tracking error, correlation or performance estimate is attempted.

## Maintenance

Run `npm test` on Node 24. TypeScript declarations are included. See
[security and contribution guidance](SECURITY.md) and the [MIT license](LICENSE).
Developed by [Future Edge Group](https://ipulseai.com/open-source) for use
alongside [iPulse AI](https://ipulseai.com/docs/my-wealth) or independently.
