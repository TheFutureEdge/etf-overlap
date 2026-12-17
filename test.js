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
