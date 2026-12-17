# ETF Overlap

Compare two holdings files as of the same date. Find the weight they share,
the securities behind the result and how much of each fund you can identify.
Works in a browser or Node.js with no runtime dependencies. All examples are
fictional. No prices, holdings feeds or issuer files are included.

## Try the calculator

Download the [release](https://github.com/TheFutureEdge/etf-overlap/releases/tag/v1.0.0)
or clone this project. From the project directory run
`python3 -m http.server 8000 --bind 127.0.0.1` and open
[the local demo](http://127.0.0.1:8000/demo.html). Edit the examples or open
your own JSON files up to 2 MB each. The demo computes in your tab without
submitting files, sending analytics or saving a portfolio to local storage.
Use holdings you have the right to analyze. Keep personal information out.

## Use the library

```sh
npm install https://github.com/TheFutureEdge/etf-overlap/releases/download/v1.0.0/thefutureedge-etf-overlap-1.0.0.tgz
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
