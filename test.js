import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareHoldings as compare } from './index.js';

const rows = (...holdings) => ({ date: '2024-02-29', holdings });
const a = rows({id:'A',weight:30},{id:' A ',weight:10},{id:'B',weight:40},{cash:true,weight:10},{id:null,weight:5});
const b = rows({id:'A',weight:50},{id:'B',weight:15},{id:'C',weight:35});
test('aggregate first, then sum minimum weights', () => {
  const report = compare(a, b);
  assert.equal(report.overlap, 55);
  assert.deepEqual(report.left, {covered:80,cash:10,unidentified:5,unreported:5,duplicates:1,securities:2});
  assert.deepEqual(report.shared, [
    {id:'A',left:40,right:50,common:40}, {id:'B',left:40,right:15,common:15},
  ]);
  assert.equal(compare(b,a).overlap, report.overlap);
  assert.equal(compare(a,a).overlap, 80);
  assert.equal(compare(b,b).overlap, 100);
});
test('zero overlap can also mean missing coverage', () => {
  const empty = rows({id:'A',weight:90,cash:true},{weight:10});
  assert.equal(compare(empty,b).left.covered, 0);
  assert.equal(compare(empty,empty).overlap, 0);
  assert.equal(compare(rows({id:'a',weight:100}),b).overlap, 0);
});
test('respect real calendar dates', () => {
  for (const date of ['2023-02-29','2024-02-28','2024-2-29',null,'']) {
    assert.throws(() => compare({ ...a,date },b), /date/);
  }
});
test('reject malformed rows, totals and units', () => {
  for (const weight of [NaN,-1,Infinity,'1',null,undefined,101]) {
    assert.throws(() => compare(rows({id:'Y',weight}),a), /weight/);
  }
  for (const bad of [null,{},rows(),rows(null),rows({weight:2,id:1}),rows({weight:1,cash:1}),
    rows({weight:60},{weight:41,cash:true})]) assert.throws(() => compare(a,bad));
});
test('stable ties, decimal tolerance and arbitrary string identifiers', () => {
  const portfolio = rows({id:'__proto__',weight:0.1},{id:'__proto__',weight:0.2},{id:'Z',weight:0.3},{cash:true,weight:99.4});
  const report = compare(portfolio,portfolio);
  assert.equal(report.overlap,0.6);
  assert.deepEqual(report.shared.map(x=>x.id),['Z','__proto__']);
  assert.equal(report.left.unreported,0);
});
test('order independent and bounded by smaller covered weight', () => {
  for(let i=0;i<=100;i++){
    const p = rows({id:'A',weight:i},{id:'B',weight:100-i});
    const original = JSON.stringify(p);
    const report = compare(p,a);
    assert.equal(report.overlap,Math.min(i,40)+Math.min(100-i,40));
    assert.ok(report.overlap<=Math.min(report.left.covered,report.right.covered));
    assert.deepEqual(report, compare(rows(...p.holdings.slice().reverse()),a));
    assert.equal(JSON.stringify(p),original);
  }
});

import { portfolioExposure, readHoldings, fundSnapshot } from './index.js';
import catalog from './funds.json' with { type: 'json' };
test('a mixed portfolio includes unshared investments, coverage and endpoints', () => {
  const result = portfolioExposure(a, b, 20, 1000);
  assert.equal(result.overlap,55);
  assert.equal(result.onlyRight,28);
  assert.equal(result.excluded,4);
  assert.equal(result.topTen,96);
  assert.equal(result.positions[0].amount,480);
  assert.equal(portfolioExposure(a,b,0).topTen,100);
  assert.equal(portfolioExposure(a,b,100).topTen,80);
  for (const invalid of [-1,101,NaN,Infinity]) assert.throws(()=>portfolioExposure(a,b,invalid));
  assert.throws(()=>portfolioExposure(a,b,50,-1));
});
test('parse common exports, reject ambiguous IDs, totals, formula text and guessed units', () => {
  const snap = text => readHoldings(text,'2026-06-30');
  assert.equal(snap('\ufeffName,Weight (%),Ticker\r\n"Company, Inc",7.5%,ABC').holdings[0].weight,7.5);
  assert.equal(snap('Weight\tISIN\n0.1\tABC').holdings[0].weight,0.1);
  for (const text of ['ticker,id,weight\nX,X,12','ticker,weight\n=BAD,9','id,weight\nA,80\nB,21','id,weight\n"A,50','id,weight\nA,,']) {
    assert.throws(()=>snap(text));
  }
});
test('all SEC pairs reconcile, with reproducible VOO/QQQ overlap', () => {
  const fund = name => fundSnapshot(catalog,name);
  const first = portfolioExposure(fund('VOO'),fund('QQQ'));
  assert.equal(first.overlap.toFixed(2),'54.51');
  assert.equal(first.shared.length,88);
  assert.equal(first.topTen.toFixed(2),'40.36');
  assert.equal(Object.keys(catalog.funds).length,13);
  assert.equal(catalog.funds.SPY.accession,'0001410368-26-089410');
  assert.equal(catalog.funds.SPY.holdings.length,503);
  assert.equal(portfolioExposure(fund('SPY'),fund('VOO')).overlap.toFixed(2),'99.73');
  assert.equal(portfolioExposure(fund('SPY'),fund('QQQ')).overlap.toFixed(2),'54.53');
  for (const x of Object.keys(catalog.funds)) for (const y of Object.keys(catalog.funds)) {
    const r = portfolioExposure(fund(x),fund(y),65);
    assert.ok(Math.abs(r.excluded+r.onlyLeft+r.onlyRight+r.sharedWeight-100)<1e-6);
    assert.equal(r.positions.filter(p => p.common > 0).length, r.shared.length);
    assert.ok(r.overlap <= Math.min(r.left.covered,r.right.covered)+1e-6);
  }
});

test('membership survives positive weights smaller than the reporting precision', () => {
  const p = portfolioExposure(rows({id:'X',weight:2e-11}),rows({id:'X',weight:30}),50);
  assert.equal(p.positions[0].common,2e-11);
  assert.equal(p.shared[0].common,p.positions[0].common);
  assert.equal(p.onlyRight,0);
  assert.ok(Math.abs(p.sharedWeight-15)<1e-9);
  const filed = portfolioExposure(fundSnapshot(catalog,'VTI'),fundSnapshot(catalog,'VXF'),50);
  assert.ok(Math.abs(filed.sharedWeight-54.935720965534)<1e-6);
});
